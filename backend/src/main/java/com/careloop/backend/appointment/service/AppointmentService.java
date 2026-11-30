package com.careloop.backend.appointment.service;

import com.careloop.backend.appointment.dto.*;
import com.careloop.backend.appointment.model.Appointment;
import com.careloop.backend.appointment.model.AppointmentStatus;
import com.careloop.backend.appointment.model.QueueToken;
import com.careloop.backend.appointment.model.WaitlistEntry;
import com.careloop.backend.appointment.repository.AppointmentRepository;
import com.careloop.backend.appointment.repository.QueueTokenRepository;
import com.careloop.backend.appointment.repository.WaitlistEntryRepository;
import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.BusinessRuleException;
import com.careloop.backend.common.exception.ConflictException;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.consent.repository.ConsentRepository;
import com.careloop.backend.doctor.model.Doctor;
import com.careloop.backend.doctor.repository.DoctorRepository;
import com.careloop.backend.notification.service.NotificationService;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AppointmentService {

    private static final List<AppointmentStatus> ACTIVE_SLOT_STATUSES =
            List.of(AppointmentStatus.CONFIRMED, AppointmentStatus.CHECKED_IN, AppointmentStatus.COMPLETED);

    private final AppointmentRepository appointmentRepository;
    private final QueueTokenRepository queueTokenRepository;
    private final WaitlistEntryRepository waitlistEntryRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final UserRepository userRepository;
    private final ConsentRepository consentRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;

    @Transactional
    public AppointmentDto bookAppointment(String email, BookAppointmentRequest request, String ipAddress) {
        User user = getUser(email);
        Patient patient = getPatientForUser(user);
        Doctor doctor = doctorRepository.findById(request.getDoctorId())
                .orElseThrow(() -> new ResourceNotFoundException("Doctor not found"));

        if (appointmentRepository.existsByDoctorIdAndAppointmentDateAndSlotAndStatusIn(
                doctor.getId(), request.getAppointmentDate(), request.getSlot(), ACTIVE_SLOT_STATUSES)) {
            throw new ConflictException("Selected slot is already booked for this doctor.");
        }

        String mode = request.getMode() != null ? request.getMode() : "IN_PERSON";
        RiskEstimate estimate = calculateMissedVisitRisk(patient, request.getAppointmentDate(), mode);

        Appointment appointment = Appointment.builder()
                .patient(patient)
                .doctor(doctor)
                .appointmentDate(request.getAppointmentDate())
                .slot(request.getSlot())
                .status(AppointmentStatus.CONFIRMED)
                .mode(mode)
                .risk(estimate.score())
                .riskReasons(String.join("|", estimate.reasons()))
                .checkedIn(false)
                .build();

        appointmentRepository.save(appointment);
        auditService.log(email, user.getRoleId(), "BOOK_APPOINTMENT", "Appointment:" + appointment.getId(), ipAddress);
        notificationService.sendDirectNotice(user, "Appointment confirmed",
                doctor.getName() + " · " + request.getAppointmentDate() + " · " + request.getSlot());

        return mapToDto(appointment, null);
    }

    @Transactional
    public AppointmentDto rescheduleAppointment(String email, UUID appointmentId, RescheduleAppointmentRequest request, String ipAddress) {
        User user = getUser(email);
        Appointment appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Appointment not found"));

        if (!"ADMIN".equalsIgnoreCase(user.getRoleId())) {
            verifyPatientOwnership(user, appointment);
        }

        if (appointment.getStatus() == AppointmentStatus.CANCELLED || appointment.getStatus() == AppointmentStatus.COMPLETED) {
            throw new BusinessRuleException("Cannot reschedule a cancelled or completed appointment.");
        }

        if (appointmentRepository.existsByDoctorIdAndAppointmentDateAndSlotAndStatusInAndIdNot(
                appointment.getDoctor().getId(), request.getAppointmentDate(), request.getSlot(), ACTIVE_SLOT_STATUSES, appointmentId)) {
            throw new ConflictException("Target slot is already booked for this doctor.");
        }

        appointment.setAppointmentDate(request.getAppointmentDate());
        appointment.setSlot(request.getSlot());
        appointment.setStatus(AppointmentStatus.CONFIRMED);
        appointmentRepository.save(appointment);

        auditService.log(email, user.getRoleId(), "RESCHEDULE_APPOINTMENT", "Appointment:" + appointmentId, ipAddress);
        return mapToDto(appointment, null);
    }

    @Transactional
    public AppointmentDto cancelAppointment(String email, UUID appointmentId, String reason, String ipAddress) {
        User user = getUser(email);
        Appointment appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Appointment not found"));

        if (!"ADMIN".equalsIgnoreCase(user.getRoleId())) {
            verifyPatientOwnership(user, appointment);
        }

        if (appointment.getStatus() == AppointmentStatus.CANCELLED) {
            throw new BusinessRuleException("Appointment is already cancelled.");
        }

        appointment.setStatus(AppointmentStatus.CANCELLED);
        appointment.setCancellationReason(reason);
        appointmentRepository.save(appointment);

        UUID offeredPatientId = null;
        Optional<WaitlistEntry> nextWaitlisted = waitlistEntryRepository
                .findFirstByDoctorIdAndPreferredDateAndStatusOrderByCreatedAtAsc(
                        appointment.getDoctor().getId(), appointment.getAppointmentDate(), "WAITING");

        if (nextWaitlisted.isPresent()) {
            WaitlistEntry entry = nextWaitlisted.get();
            entry.setStatus("OFFERED");
            entry.setOfferedAppointmentId(appointment.getId());
            waitlistEntryRepository.save(entry);
            offeredPatientId = entry.getPatient().getId();

            notificationService.sendDirectNotice(
                    entry.getPatient().getUser(),
                    "Waitlist slot offered",
                    "A slot opened with " + appointment.getDoctor().getName() + " on "
                            + appointment.getAppointmentDate() + " at " + appointment.getSlot() + ".");
            auditService.log(email, user.getRoleId(), "OFFER_WAITLIST_SLOT",
                    "WaitlistEntry:" + entry.getId(), ipAddress);
        }

        auditService.log(email, user.getRoleId(), "CANCEL_APPOINTMENT", "Appointment:" + appointmentId, ipAddress);
        return mapToDto(appointment, offeredPatientId);
    }

    @Transactional
    public WaitlistEntryDto joinWaitlist(String email, WaitlistRequest request, String ipAddress) {
        User user = getUser(email);
        Patient patient = getPatientForUser(user);
        Doctor doctor = doctorRepository.findById(request.getDoctorId())
                .orElseThrow(() -> new ResourceNotFoundException("Doctor not found"));

        WaitlistEntry entry = WaitlistEntry.builder()
                .patient(patient)
                .doctor(doctor)
                .preferredDate(request.getPreferredDate())
                .preferredSlot(request.getPreferredSlot())
                .status("WAITING")
                .build();
        waitlistEntryRepository.save(entry);
        auditService.log(email, user.getRoleId(), "JOIN_WAITLIST", "WaitlistEntry:" + entry.getId(), ipAddress);
        return mapWaitlistDto(entry);
    }

    @Transactional
    public AppointmentDto acceptWaitlistOffer(String email, UUID waitlistId, String ipAddress) {
        User user = getUser(email);
        Patient patient = getPatientForUser(user);
        WaitlistEntry entry = waitlistEntryRepository.findById(waitlistId)
                .orElseThrow(() -> new ResourceNotFoundException("Waitlist entry not found"));

        if (!entry.getPatient().getId().equals(patient.getId())) {
            throw new AccessDeniedException("You cannot accept another patient's waitlist offer.");
        }
        if (!"OFFERED".equals(entry.getStatus()) || entry.getOfferedAppointmentId() == null) {
            throw new BusinessRuleException("This waitlist entry does not have an active slot offer.");
        }

        Appointment cancelled = appointmentRepository.findById(entry.getOfferedAppointmentId())
                .orElseThrow(() -> new ResourceNotFoundException("Offered appointment slot not found"));

        if (appointmentRepository.existsByDoctorIdAndAppointmentDateAndSlotAndStatusIn(
                cancelled.getDoctor().getId(), cancelled.getAppointmentDate(), cancelled.getSlot(), ACTIVE_SLOT_STATUSES)) {
            throw new ConflictException("The offered slot is no longer available.");
        }

        Appointment booked = Appointment.builder()
                .patient(patient)
                .doctor(cancelled.getDoctor())
                .appointmentDate(cancelled.getAppointmentDate())
                .slot(cancelled.getSlot())
                .status(AppointmentStatus.CONFIRMED)
                .mode(cancelled.getMode())
                .risk(10)
                .riskReasons("Waitlist confirmed|High patient intent|Reminders checked")
                .build();
        appointmentRepository.save(booked);

        entry.setStatus("BOOKED");
        waitlistEntryRepository.save(entry);
        auditService.log(email, user.getRoleId(), "ACCEPT_WAITLIST_OFFER", "Appointment:" + booked.getId(), ipAddress);

        return mapToDto(booked, null);
    }

    public List<AppointmentDto> getMyAppointments(String email) {
        User user = getUser(email);
        if ("DOCTOR".equalsIgnoreCase(user.getRoleId())) {
            Doctor doctor = doctorRepository.findByUser(user)
                    .orElseThrow(() -> new ResourceNotFoundException("Doctor profile not found"));
            return appointmentRepository.findByDoctorIdOrderByAppointmentDateAscSlotAsc(doctor.getId()).stream()
                    .map(a -> mapToDto(a, null))
                    .toList();
        }
        Patient patient = getPatientForUser(user);
        return appointmentRepository.findByPatientIdOrderByAppointmentDateDescSlotAsc(patient.getId()).stream()
                .map(a -> mapToDto(a, null))
                .toList();
    }

    public List<AppointmentDto> getCalendar(LocalDate date) {
        LocalDate target = date != null ? date : LocalDate.now();
        return appointmentRepository.findByAppointmentDateOrderBySlotAsc(target).stream()
                .map(a -> mapToDto(a, null))
                .toList();
    }

    public List<OverbookingSuggestionDto> getOverbookingSuggestions(LocalDate date) {
        LocalDate target = date != null ? date : LocalDate.now();
        List<Appointment> dayAppts = appointmentRepository.findByAppointmentDateOrderBySlotAsc(target);

        Map<Doctor, List<Appointment>> byDoctor = dayAppts.stream()
                .filter(a -> a.getStatus() == AppointmentStatus.CONFIRMED || a.getStatus() == AppointmentStatus.CHECKED_IN)
                .collect(Collectors.groupingBy(Appointment::getDoctor));

        List<OverbookingSuggestionDto> suggestions = new ArrayList<>();
        for (Map.Entry<Doctor, List<Appointment>> entry : byDoctor.entrySet()) {
            int atRiskCount = (int) entry.getValue().stream().filter(a -> a.getRisk() >= 60).count();
            int extraSlots = Math.floorDiv(atRiskCount, 6);
            suggestions.add(OverbookingSuggestionDto.builder()
                    .doctorId(entry.getKey().getId())
                    .doctorName(entry.getKey().getName())
                    .date(target)
                    .atRiskAppointments(atRiskCount)
                    .suggestedExtraSlots(extraSlots)
                    .rule("1 extra slot per 6 at-risk appointments (risk >= 60)")
                    .staffApprovalRequired(true)
                    .build());
        }
        return suggestions;
    }

    public List<CheckInResponse> getQueue(LocalDate date) {
        LocalDate target = date != null ? date : LocalDate.now();
        return queueTokenRepository.findByQueueDateOrderByTokenNumberAsc(target).stream()
                .map(this::mapCheckInResponse)
                .toList();
    }

    @Transactional
    public CheckInResponse checkIn(String email, CheckInRequest request, String ipAddress) {
        User user = getUser(email);
        Appointment appointment = appointmentRepository.findById(request.getAppointmentId())
                .orElseThrow(() -> new ResourceNotFoundException("Appointment not found"));

        if (!"ADMIN".equalsIgnoreCase(user.getRoleId())) {
            verifyPatientOwnership(user, appointment);
        }

        return issueOrReturnToken(appointment, email, user.getRoleId(), ipAddress);
    }

    @Transactional
    public CheckInResponse issueTokenByReception(String email, UUID appointmentId, String ipAddress) {
        User admin = getUser(email);
        Appointment appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Appointment not found"));
        return issueOrReturnToken(appointment, email, admin.getRoleId(), ipAddress);
    }

    private CheckInResponse issueOrReturnToken(Appointment appointment, String actor, String role, String ipAddress) {
        Optional<QueueToken> existing = queueTokenRepository.findByAppointmentId(appointment.getId());
        if (existing.isPresent()) {
            return mapCheckInResponse(existing.get());
        }

        if (appointment.getStatus() == AppointmentStatus.CANCELLED) {
            throw new BusinessRuleException("Cannot check in a cancelled appointment.");
        }

        LocalDate queueDate = appointment.getAppointmentDate();
        int nextNumber = queueTokenRepository.findTopByQueueDateOrderByTokenNumberDesc(queueDate)
                .map(t -> t.getTokenNumber() + 1)
                .orElse(1);
        int waitingCount = (int) queueTokenRepository.countByQueueDateAndStatus(queueDate, "WAITING");
        int position = waitingCount + 1;
        int estimatedWait = position * 15;
        String tokenCode = String.format("A-%03d", nextNumber);

        QueueToken token = QueueToken.builder()
                .appointment(appointment)
                .patient(appointment.getPatient())
                .queueDate(queueDate)
                .tokenNumber(nextNumber)
                .tokenCode(tokenCode)
                .position(position)
                .estimatedWaitMinutes(estimatedWait)
                .status("WAITING")
                .build();
        queueTokenRepository.save(token);

        appointment.setCheckedIn(true);
        appointment.setStatus(AppointmentStatus.CHECKED_IN);
        appointmentRepository.save(appointment);

        auditService.log(actor, role, "CHECKIN_TOKEN_ISSUED", "QueueToken:" + token.getId(), ipAddress);
        return mapCheckInResponse(token);
    }

    private record RiskEstimate(int score, List<String> reasons) {
    }

    private RiskEstimate calculateMissedVisitRisk(Patient patient, LocalDate date, String mode) {
        int score = 15;
        List<String> reasons = new ArrayList<>();

        long priorMissed = appointmentRepository.findByPatientIdOrderByAppointmentDateDescSlotAsc(patient.getId())
                .stream()
                .filter(a -> a.getStatus() == AppointmentStatus.MISSED)
                .count();
        if (priorMissed > 0) {
            score += 35;
            reasons.add("Previous missed visit history");
        } else {
            reasons.add("Regular attendance history");
        }

        boolean remindersEnabled = consentRepository.findByPatient(patient)
                .map(Consent::isReminders)
                .orElse(true);
        if (!remindersEnabled) {
            score += 20;
            reasons.add("Care reminders disabled");
        } else {
            reasons.add("Reminders enabled");
        }

        if ("IN_PERSON".equalsIgnoreCase(mode)) {
            score += 5;
            reasons.add("In-person travel required");
        } else {
            reasons.add("Teleconsult mode lowers travel friction");
        }

        if (date.isAfter(LocalDate.now().plusDays(7))) {
            score += 10;
            reasons.add("Lead time > 7 days");
        }

        return new RiskEstimate(Math.min(95, score), reasons.stream().limit(3).toList());
    }

    private User getUser(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private Patient getPatientForUser(User user) {
        return patientRepository.findByUser(user)
                .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));
    }

    private void verifyPatientOwnership(User user, Appointment appointment) {
        Patient patient = getPatientForUser(user);
        if (!appointment.getPatient().getId().equals(patient.getId())) {
            throw new AccessDeniedException("You can only access or modify your own appointments.");
        }
    }

    private AppointmentDto mapToDto(Appointment appointment, UUID offeredWaitlistPatientId) {
        String tokenCode = queueTokenRepository.findByAppointmentId(appointment.getId())
                .map(QueueToken::getTokenCode)
                .orElse(null);

        List<String> parsedReasons = appointment.getRiskReasons() != null && !appointment.getRiskReasons().isBlank()
                ? Arrays.asList(appointment.getRiskReasons().split("\\|"))
                : List.of("Reminders checked", "Schedule verified");

        return AppointmentDto.builder()
                .id(appointment.getId())
                .patientId(appointment.getPatient().getId())
                .patientName(appointment.getPatient().getName())
                .doctorId(appointment.getDoctor().getId())
                .doctorName(appointment.getDoctor().getName())
                .appointmentDate(appointment.getAppointmentDate())
                .slot(appointment.getSlot())
                .status(appointment.getStatus())
                .mode(appointment.getMode())
                .risk(appointment.getRisk())
                .riskReasons(parsedReasons)
                .checkedIn(appointment.isCheckedIn())
                .queueToken(tokenCode)
                .offeredWaitlistPatientId(offeredWaitlistPatientId)
                .build();
    }

    private CheckInResponse mapCheckInResponse(QueueToken token) {
        return CheckInResponse.builder()
                .appointmentId(token.getAppointment().getId())
                .patientId(token.getPatient().getId())
                .patientName(token.getPatient().getName())
                .queueDate(token.getQueueDate())
                .queueToken(token.getTokenCode())
                .position(token.getPosition())
                .estimatedWaitMinutes(token.getEstimatedWaitMinutes())
                .status(token.getStatus())
                .build();
    }

    private WaitlistEntryDto mapWaitlistDto(WaitlistEntry entry) {
        return WaitlistEntryDto.builder()
                .id(entry.getId())
                .patientId(entry.getPatient().getId())
                .doctorId(entry.getDoctor().getId())
                .preferredDate(entry.getPreferredDate())
                .preferredSlot(entry.getPreferredSlot())
                .status(entry.getStatus())
                .offeredAppointmentId(entry.getOfferedAppointmentId())
                .build();
    }
}
