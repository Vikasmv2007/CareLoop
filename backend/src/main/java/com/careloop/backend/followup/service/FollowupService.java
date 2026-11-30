package com.careloop.backend.followup.service;

import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.BusinessRuleException;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.consent.repository.ConsentRepository;
import com.careloop.backend.followup.dto.*;
import com.careloop.backend.followup.model.Followup;
import com.careloop.backend.followup.model.FollowupStatus;
import com.careloop.backend.followup.model.MissedVisitReason;
import com.careloop.backend.followup.repository.FollowupRepository;
import com.careloop.backend.notification.service.NotificationService;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.task.model.TaskPriority;
import com.careloop.backend.task.service.TaskService;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class FollowupService {

    private final FollowupRepository followupRepository;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;
    private final ConsentRepository consentRepository;
    private final TaskService taskService;
    private final NotificationService notificationService;
    private final AuditService auditService;

    public List<FollowupDto> getMyFollowups(String email) {
        User user = getUser(email);
        Patient patient = patientRepository.findByUser(user)
                .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));
        return followupRepository.findByPatientIdOrderByDueDateAsc(patient.getId()).stream()
                .map(this::mapToDto)
                .toList();
    }

    public List<FollowupDto> getOverdueFollowups() {
        return followupRepository.findByStatusOrderByDueDateAsc(FollowupStatus.OVERDUE).stream()
                .map(this::mapToDto)
                .toList();
    }

    @Transactional
    public FollowupDto submitMissedReason(
            String email, UUID followupId, MissedReasonRequest request, String ipAddress) {
        User user = getUser(email);
        Followup followup = followupRepository.findById(followupId)
                .orElseThrow(() -> new ResourceNotFoundException("Follow-up not found"));

        if (!"ADMIN".equalsIgnoreCase(user.getRoleId())) {
            Patient patient = patientRepository.findByUser(user)
                    .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));
            if (!followup.getPatient().getId().equals(patient.getId())) {
                throw new AccessDeniedException("You can only update your own follow-ups.");
            }
        }

        followup.setStatus(FollowupStatus.MISSED);
        followup.setMissedReason(request.getReason());
        followupRepository.save(followup);

        TaskPriority priority = request.getReason() == MissedVisitReason.UNWELL
                ? TaskPriority.HIGH
                : TaskPriority.ROUTINE;
        String assignedRole = request.getReason() == MissedVisitReason.UNWELL ? "DOCTOR" : "ADMIN";
        String taskTitle = switch (request.getReason()) {
            case FEELING_FINE -> "Missed follow-up (FEELING_FINE); confirm care closure or guidance";
            case TOO_FAR -> "Missed follow-up (TOO_FAR); offer a teleconsult slot";
            case COST -> "Missed follow-up (COST); discuss hospital payment support options";
            case FORGOT -> "Missed follow-up (FORGOT); assist patient with rescheduling";
            case UNWELL -> "Missed follow-up (UNWELL); urgent nurse or doctor check-in";
        };

        taskService.createSystemTask(
                followup.getPatient(),
                taskTitle,
                priority,
                assignedRole,
                "MISSED_FOLLOWUP",
                followup.getId(),
                email,
                user.getRoleId(),
                ipAddress
        );

        auditService.log(email, user.getRoleId(), "FOLLOWUP_MISSED_REASON_" + request.getReason().name(),
                "Followup:" + followupId, ipAddress);
        return mapToDto(followup);
    }

    @Transactional
    public FollowupDto submitWeekAfterCheckin(
            String email, UUID followupId, CheckInAnswerRequest request, String ipAddress) {
        User user = getUser(email);
        Patient patient = patientRepository.findByUser(user)
                .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));

        Followup followup = followupRepository.findById(followupId)
                .orElseThrow(() -> new ResourceNotFoundException("Follow-up not found"));
        if (!followup.getPatient().getId().equals(patient.getId())) {
            throw new AccessDeniedException("You can only respond to your own check-in.");
        }

        String normalized = request.getAnswer().trim().toUpperCase();
        if (!"WELL".equals(normalized) && !"UNWELL".equals(normalized)) {
            throw new BusinessRuleException("Check-in answer must be WELL or UNWELL.");
        }

        followup.setWeekAfterCheckinStatus(normalized);
        followupRepository.save(followup);

        if ("UNWELL".equals(normalized)) {
            taskService.createSystemTask(
                    patient,
                    "Patient feels UNWELL on week-after-visit check-in; nurse or doctor check-in required",
                    TaskPriority.HIGH,
                    "DOCTOR",
                    "WEEK_AFTER_CHECKIN",
                    followup.getId(),
                    email,
                    user.getRoleId(),
                    ipAddress
            );
        }

        auditService.log(email, user.getRoleId(), "WEEK_AFTER_CHECKIN_" + normalized,
                "Followup:" + followupId, ipAddress);
        return mapToDto(followup);
    }

    @Transactional
    public int runFollowupMaintenance(LocalDate referenceDate) {
        int processed = 0;

        // 1. Reminder 48 hours before follow-up
        List<Followup> upcoming = followupRepository.findByStatusAndDueDateBetween(
                FollowupStatus.SCHEDULED, referenceDate, referenceDate.plusDays(2));
        for (Followup f : upcoming) {
            notificationService.sendReminderIfConsented(
                    f.getPatient(),
                    "Upcoming follow-up reminder",
                    "Your " + f.getFollowupType() + " follow-up with " + f.getDoctor().getName()
                            + " is scheduled for " + f.getDueDate() + ".",
                    "SYSTEM",
                    "SYSTEM",
                    "127.0.0.1"
            );
            f.setStatus(FollowupStatus.REMINDED_48H);
            f.setReminder48hSentAt(OffsetDateTime.now());
            followupRepository.save(f);
            auditService.log("SYSTEM", "SYSTEM", "FOLLOWUP_48H_REMINDER", "Followup:" + f.getId(), "127.0.0.1");
            processed++;
        }

        // 2. Mark overdue follow-ups
        List<Followup> pastDue = followupRepository.findByStatusInAndDueDateBefore(
                List.of(FollowupStatus.SCHEDULED, FollowupStatus.REMINDED_48H), referenceDate);
        for (Followup f : pastDue) {
            f.setStatus(FollowupStatus.OVERDUE);
            followupRepository.save(f);
            auditService.log("SYSTEM", "SYSTEM", "FOLLOWUP_MARKED_OVERDUE", "Followup:" + f.getId(), "127.0.0.1");
            processed++;
        }

        // 3. One week after visit check-in (strictly clinical, never include promotional offers)
        List<Followup> pendingCheckins = followupRepository.findByWeekAfterCheckinSentAtIsNull();
        for (Followup f : pendingCheckins) {
            if (f.getAppointment() != null
                    && !f.getAppointment().getAppointmentDate().isAfter(referenceDate.minusDays(7))) {
                notificationService.sendReminderIfConsented(
                        f.getPatient(),
                        "One-week care check-in",
                        "It has been one week since your visit with " + f.getDoctor().getName()
                                + ". Please let us know if you are feeling WELL or UNWELL.",
                        "SYSTEM",
                        "SYSTEM",
                        "127.0.0.1"
                );
                f.setWeekAfterCheckinSentAt(OffsetDateTime.now());
                f.setWeekAfterCheckinStatus("SENT");
                followupRepository.save(f);
                auditService.log("SYSTEM", "SYSTEM", "WEEK_AFTER_CHECKIN_SENT", "Followup:" + f.getId(), "127.0.0.1");
                processed++;
            }
        }

        return processed;
    }

    @Transactional
    public FollowupDto markCalled(String email, UUID followupId, String ipAddress) {
        User user = getUser(email);
        Followup followup = followupRepository.findById(followupId)
                .orElseThrow(() -> new ResourceNotFoundException("Follow-up not found"));
        followup.setCalledAt(OffsetDateTime.now());
        followup.setCalledBy(email);
        followupRepository.save(followup);
        auditService.log(email, user.getRoleId(), "FOLLOWUP_MARK_CALLED", "Followup:" + followupId, ipAddress);
        return mapToDto(followup);
    }

    @Transactional
    public FollowupDto rescheduleFollowup(
            String email, UUID followupId, RescheduleFollowupRequest request, String ipAddress) {
        User user = getUser(email);
        Followup followup = followupRepository.findById(followupId)
                .orElseThrow(() -> new ResourceNotFoundException("Follow-up not found"));
        followup.setDueDate(request.getDueDate());
        if (request.getFollowupType() != null && !request.getFollowupType().isBlank()) {
            followup.setFollowupType(request.getFollowupType().trim().toUpperCase());
        }
        followup.setStatus(FollowupStatus.SCHEDULED);
        followup.setMissedReason(null);
        followupRepository.save(followup);

        notificationService.sendReminderIfConsented(
                followup.getPatient(),
                "Follow-up rescheduled",
                "Your follow-up with " + followup.getDoctor().getName() + " has been rescheduled to "
                        + followup.getDueDate() + ".",
                email,
                user.getRoleId(),
                ipAddress
        );
        auditService.log(email, user.getRoleId(), "FOLLOWUP_RESCHEDULED", "Followup:" + followupId, ipAddress);
        return mapToDto(followup);
    }

    @Transactional
    public VoiceCheckinResponse voiceCheckin(
            String email, UUID followupId, VoiceCheckinRequest request, String ipAddress) {
        User user = getUser(email);
        Followup followup = followupRepository.findById(followupId)
                .orElseThrow(() -> new ResourceNotFoundException("Follow-up not found"));

        if (!"ADMIN".equalsIgnoreCase(user.getRoleId())) {
            Patient patient = patientRepository.findByUser(user)
                    .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));
            if (!followup.getPatient().getId().equals(patient.getId())) {
                throw new AccessDeniedException("You can only access your own voice check-in.");
            }
        }

        boolean recordingConsent = consentRepository.findByPatient(followup.getPatient())
                .map(Consent::isRecording)
                .orElse(false);

        if (request.isRecordCall() && !recordingConsent) {
            throw new BusinessRuleException("AI call recording requires explicit patient recording consent.");
        }

        String lang = request.getLanguage().trim().toUpperCase();
        if (!"KANNADA".equals(lang) && !"HINGLISH".equals(lang)) {
            throw new BusinessRuleException("Voice check-in supports KANNADA or HINGLISH.");
        }

        String doctorName = followup.getDoctor().getName();
        String patientName = followup.getPatient().getName();
        String disclosure = "KANNADA".equals(lang)
                ? "Idu CareLoop swachalita (AI) check-in kare. Neevu yaava samayadalladaru manava nurse athava reception jote maatanaadabahudu."
                : "Yeh CareLoop ki automated AI check-in call hai. Aap kisi bhi samay human nurse ya reception se baat karne ke liye 0 daba sakte hain.";

        String script = "KANNADA".equals(lang)
                ? "Namaskara " + patientName + ", " + doctorName + " avara follow-up bheti " + followup.getDueDate()
                  + " randu ide. Neevu chennagiddira? Illandre 1 ottiri, manava nurse jote maatanaadalu 0 ottiri."
                : "Namaste " + patientName + ", " + doctorName + " ke saath aapka follow-up " + followup.getDueDate()
                  + " ko hai. Kya aap theek mehsoos kar rahe hain? Human nurse se baat karne ke liye 0 dabayein.";

        String humanOption = "Press 0 or click 'Talk to human nurse / reception' for immediate staff callback.";

        if (request.isConnectHuman()) {
            taskService.createSystemTask(
                    followup.getPatient(),
                    "Patient requested human nurse/reception transfer from voice check-in (" + lang + ")",
                    TaskPriority.HIGH,
                    "ADMIN",
                    "VOICE_CHECKIN_HUMAN_TRANSFER",
                    followup.getId(),
                    email,
                    user.getRoleId(),
                    ipAddress
            );
        }

        auditService.log(email, user.getRoleId(), "VOICE_CHECKIN_" + lang, "Followup:" + followupId, ipAddress);
        return VoiceCheckinResponse.builder()
                .followupId(followupId)
                .language(lang)
                .disclosure(disclosure)
                .script(script)
                .humanTransferOption(humanOption)
                .recordingConsentEnabled(recordingConsent)
                .recorded(request.isRecordCall() && recordingConsent)
                .humanRequested(request.isConnectHuman())
                .build();
    }

    private User getUser(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private FollowupDto mapToDto(Followup f) {
        String script = "Template FC-01: Namaste " + f.getPatient().getName()
                + ", this is a gentle care check-in from Sanjeevani Hospital regarding your follow-up with "
                + f.getDoctor().getName() + " due on " + f.getDueDate()
                + ". Would you like help rescheduling in-person or via teleconsult?";
        return FollowupDto.builder()
                .id(f.getId())
                .patientId(f.getPatient().getId())
                .patientName(f.getPatient().getName())
                .doctorId(f.getDoctor().getId())
                .doctorName(f.getDoctor().getName())
                .dueDate(f.getDueDate())
                .followupType(f.getFollowupType())
                .status(f.getStatus())
                .missedReason(f.getMissedReason())
                .reminder48hSentAt(f.getReminder48hSentAt())
                .weekAfterCheckinSentAt(f.getWeekAfterCheckinSentAt())
                .weekAfterCheckinStatus(f.getWeekAfterCheckinStatus())
                .suggestedScript(script)
                .calledAt(f.getCalledAt())
                .calledBy(f.getCalledBy())
                .build();
    }
}
