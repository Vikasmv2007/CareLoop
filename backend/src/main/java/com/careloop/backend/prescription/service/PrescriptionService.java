package com.careloop.backend.prescription.service;

import com.careloop.backend.appointment.model.Appointment;
import com.careloop.backend.appointment.repository.AppointmentRepository;
import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.BusinessRuleException;
import com.careloop.backend.common.exception.ConsentRequiredException;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.consent.repository.ConsentRepository;
import com.careloop.backend.doctor.model.Doctor;
import com.careloop.backend.doctor.model.MedicalSystem;
import com.careloop.backend.doctor.repository.DoctorRepository;
import com.careloop.backend.followup.model.Followup;
import com.careloop.backend.followup.model.FollowupStatus;
import com.careloop.backend.followup.repository.FollowupRepository;
import com.careloop.backend.notification.service.NotificationService;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.prescription.dto.*;
import com.careloop.backend.prescription.model.*;
import com.careloop.backend.prescription.repository.DoseLogRepository;
import com.careloop.backend.prescription.repository.PrescriptionRepository;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PrescriptionService {

    private final PrescriptionRepository prescriptionRepository;
    private final DoseLogRepository doseLogRepository;
    private final DoctorRepository doctorRepository;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;
    private final AppointmentRepository appointmentRepository;
    private final ConsentRepository consentRepository;
    private final FollowupRepository followupRepository;
    private final DrugInteractionService interactionService;
    private final NotificationService notificationService;
    private final AuditService auditService;

    @Transactional
    public PrescriptionDto createPrescription(String doctorEmail, CreatePrescriptionRequest request, String ipAddress) {
        Doctor doctor = doctorRepository.findByUserEmail(doctorEmail)
                .orElseThrow(() -> new ResourceNotFoundException("Doctor profile not found"));
        Patient patient = patientRepository.findById(request.getPatientId())
                .orElseThrow(() -> new ResourceNotFoundException("Patient not found"));

        if (!appointmentRepository.existsByDoctorIdAndPatientId(doctor.getId(), patient.getId())) {
            throw new AccessDeniedException("Only a doctor assigned to this patient via an appointment can prescribe.");
        }

        if (request.getSystem() != doctor.getSystem()) {
            throw new BusinessRuleException("Doctors can only prescribe in their own system (" + doctor.getSystem() + ").");
        }

        Appointment appointment = null;
        if (request.getAppointmentId() != null) {
            appointment = appointmentRepository.findById(request.getAppointmentId())
                    .orElseThrow(() -> new ResourceNotFoundException("Appointment not found"));
            if (!appointment.getDoctor().getId().equals(doctor.getId())
                    || !appointment.getPatient().getId().equals(patient.getId())) {
                throw new AccessDeniedException("Appointment does not belong to this doctor and patient.");
            }
        }

        if (request.getItems() == null || request.getItems().isEmpty()) {
            throw new BusinessRuleException("Prescription must contain at least one medication.");
        }

        String patientAllergies = patient.getAllergies() != null ? patient.getAllergies().toLowerCase() : "";
        for (PrescriptionItemRequest itemReq : request.getItems()) {
            if (itemReq.getDrug() == null || itemReq.getDrug().trim().isEmpty()) {
                throw new BusinessRuleException("Prescription item drug name is required.");
            }
            String drugName = itemReq.getDrug().trim().toLowerCase();
            boolean isPenicillinDrug = drugName.contains("amoxicillin") || drugName.contains("penicillin") || drugName.contains("ampicillin");
            boolean hasPenicillinAllergy = patientAllergies.contains("penicillin") || patientAllergies.contains("amoxi");
            if (isPenicillinDrug && hasPenicillinAllergy) {
                auditService.log(doctorEmail, "DOCTOR", "PRESCRIPTION_ALLERGY_BLOCKED", "Safety event: Known severe allergy conflict detected and blocked", ipAddress);
                throw new BusinessRuleException("Severe known allergy conflict: Patient has a recorded penicillin allergy. Prescription for " + itemReq.getDrug().trim() + " is blocked for clinical safety.");
            }
        }

        List<String> existingActiveDrugs = prescriptionRepository
                .findByPatientIdAndStatus(patient.getId(), PrescriptionStatus.ACTIVE)
                .stream()
                .flatMap(p -> p.getItems().stream())
                .map(PrescriptionItem::getDrugName)
                .toList();

        List<String> newDrugs = request.getItems().stream()
                .map(PrescriptionItemRequest::getDrug)
                .toList();

        List<InteractionWarningDto> warnings = interactionService.checkDrugList(newDrugs, existingActiveDrugs);

        int maxDuration = request.getItems().stream()
                .mapToInt(PrescriptionItemRequest::getDurationDays)
                .max()
                .orElse(30);

        Prescription prescription = Prescription.builder()
                .patient(patient)
                .doctor(doctor)
                .appointment(appointment)
                .system(doctor.getSystem())
                .status(PrescriptionStatus.ACTIVE)
                .validUntil(LocalDate.now().plusDays(maxDuration))
                .followupDate(request.getFollowupDate())
                .followupType(request.getFollowupType() != null ? request.getFollowupType() : "IN_PERSON")
                .notes(request.getNotes())
                .build();

        for (PrescriptionItemRequest itemReq : request.getItems()) {
            int totalQty = itemReq.getDosesPerDay() * itemReq.getDurationDays();
            PrescriptionItem item = PrescriptionItem.builder()
                    .prescription(prescription)
                    .drugName(itemReq.getDrug().trim())
                    .dose(itemReq.getDose())
                    .frequency(itemReq.getFrequency())
                    .dosesPerDay(itemReq.getDosesPerDay())
                    .durationDays(itemReq.getDurationDays())
                    .totalQuantity(totalQty)
                    .remainingQuantity(totalQty)
                    .refillAllowed(itemReq.isRefillAllowed())
                    .instructions(itemReq.getInstructions())
                    .build();
            prescription.getItems().add(item);
        }

        Prescription saved = prescriptionRepository.save(prescription);

        List<DoseLog> schedule = new ArrayList<>();
        OffsetDateTime baseStart = LocalDate.now().atTime(8, 0).atOffset(ZoneOffset.UTC);
        for (PrescriptionItem item : saved.getItems()) {
            int hoursInterval = Math.max(1, 24 / Math.max(1, item.getDosesPerDay()));
            for (int day = 0; day < item.getDurationDays(); day++) {
                for (int d = 0; d < item.getDosesPerDay(); d++) {
                    OffsetDateTime scheduledTime = baseStart.plusDays(day).plusHours((long) d * hoursInterval);
                    schedule.add(DoseLog.builder()
                            .prescriptionItem(item)
                            .patient(patient)
                            .scheduledAt(scheduledTime)
                            .status(DoseStatus.SCHEDULED)
                            .build());
                }
            }
        }
        doseLogRepository.saveAll(schedule);

        if (request.getFollowupDate() != null) {
            Followup followup = Followup.builder()
                    .patient(patient)
                    .doctor(doctor)
                    .appointment(appointment)
                    .prescriptionId(saved.getId())
                    .dueDate(request.getFollowupDate())
                    .followupType(saved.getFollowupType())
                    .status(FollowupStatus.SCHEDULED)
                    .build();
            followupRepository.save(followup);
        }

        notificationService.sendDirectNotice(patient.getUser(), "New prescription issued",
                doctor.getName() + " issued a new " + doctor.getSystem() + " prescription.");
        auditService.log(doctorEmail, "DOCTOR", "CREATE_PRESCRIPTION", "Prescription:" + saved.getId(), ipAddress);

        return mapToDto(saved, warnings);
    }

    public List<PrescriptionDto> getMyPrescriptions(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Patient patient = patientRepository.findByUser(user)
                .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));
        return prescriptionRepository.findByPatientIdOrderByCreatedAtDesc(patient.getId()).stream()
                .map(p -> mapToDto(p, List.of()))
                .toList();
    }

    public PrescriptionExplanationDto explainMyPrescription(String email, UUID prescriptionId) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Patient patient = patientRepository.findByUser(user)
                .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));

        Prescription rx = prescriptionRepository.findById(prescriptionId)
                .orElseThrow(() -> new ResourceNotFoundException("Prescription not found"));
        if (!rx.getPatient().getId().equals(patient.getId())) {
            throw new AccessDeniedException("You can only explain your own prescriptions.");
        }

        List<PrescriptionExplanationDto.ItemExplanation> items = rx.getItems().stream()
                .map(i -> PrescriptionExplanationDto.ItemExplanation.builder()
                        .drug(i.getDrugName())
                        .plainLanguageSummary(String.format(
                                "Take %s %s (%s) for %d days.",
                                i.getDose(), i.getFrequency().toLowerCase(),
                                i.getInstructions() != null ? i.getInstructions() : "as directed",
                                i.getDurationDays()))
                        .timingAndRefillNote(i.isRefillAllowed()
                                ? "Refill is allowed if active; pharmacist and doctor review still apply."
                                : "Refill is not enabled; book a follow-up before continuing.")
                        .build())
                .toList();

        return PrescriptionExplanationDto.builder()
                .prescriptionId(rx.getId())
                .doctorName(rx.getDoctor().getName())
                .system(rx.getSystem())
                .validUntil(rx.getValidUntil())
                .items(items)
                .safetyNotice("Take each medicine exactly as shown in your doctor's prescription. Never double a missed dose.")
                .source("Doctor-issued structured prescription #" + rx.getId())
                .build();
    }

    public List<PrescriptionDto> getPatientPrescriptions(String actorEmail, UUID patientId) {
        User actor = userRepository.findByEmail(actorEmail)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient not found"));

        if ("DOCTOR".equalsIgnoreCase(actor.getRoleId())) {
            if (!appointmentRepository.existsByDoctorUserEmailAndPatientId(actorEmail, patientId)) {
                throw new AccessDeniedException("Doctor can only view prescriptions for patients with appointments.");
            }
        } else if ("PHARMACIST".equalsIgnoreCase(actor.getRoleId())) {
            boolean pharmacyAllowed = consentRepository.findByPatient(patient)
                    .map(Consent::isPharmacy)
                    .orElse(true);
            if (!pharmacyAllowed) {
                throw new ConsentRequiredException("Patient has disabled pharmacy sharing consent.");
            }
        } else if (!"ADMIN".equalsIgnoreCase(actor.getRoleId())) {
            throw new AccessDeniedException("Access denied");
        }

        return prescriptionRepository.findByPatientIdOrderByCreatedAtDesc(patientId).stream()
                .map(p -> mapToDto(p, List.of()))
                .toList();
    }

    public CrossSystemMedicinesDto getCrossSystemMedicines(String doctorEmail, UUID patientId, String ipAddress) {
        Doctor viewer = doctorRepository.findByUserEmail(doctorEmail)
                .orElseThrow(() -> new ResourceNotFoundException("Doctor profile not found"));
        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient not found"));

        if (!appointmentRepository.existsByDoctorIdAndPatientId(viewer.getId(), patient.getId())) {
            throw new AccessDeniedException("Doctor must be assigned to the patient to view cross-system medicines.");
        }

        boolean careTeamAllowed = consentRepository.findByPatient(patient)
                .map(Consent::isCareTeam)
                .orElse(true);
        if (!careTeamAllowed) {
            throw new ConsentRequiredException("Patient has disabled care-team sharing consent for cross-system medicines.");
        }

        MedicalSystem otherSystem = viewer.getSystem() == MedicalSystem.ALLOPATHY
                ? MedicalSystem.AYURVEDA
                : MedicalSystem.ALLOPATHY;

        List<Prescription> activeAll = prescriptionRepository.findByPatientIdAndStatus(patientId, PrescriptionStatus.ACTIVE);
        List<Prescription> viewerList = activeAll.stream().filter(p -> p.getSystem() == viewer.getSystem()).toList();
        List<Prescription> otherList = activeAll.stream().filter(p -> p.getSystem() == otherSystem).toList();

        List<String> viewerDrugs = viewerList.stream()
                .flatMap(p -> p.getItems().stream())
                .map(PrescriptionItem::getDrugName)
                .toList();
        List<String> otherDrugs = otherList.stream()
                .flatMap(p -> p.getItems().stream())
                .map(PrescriptionItem::getDrugName)
                .toList();

        List<InteractionWarningDto> flags = interactionService.checkDrugList(otherDrugs, viewerDrugs);

        auditService.log(doctorEmail, "DOCTOR", "VIEW_CROSS_SYSTEM_MEDICINES", "Patient:" + patientId, ipAddress);

        return CrossSystemMedicinesDto.builder()
                .patientId(patient.getId())
                .patientName(patient.getName())
                .viewerSystem(viewer.getSystem())
                .otherSystem(otherSystem)
                .otherSystemPrescriptions(otherList.stream().map(p -> mapToDto(p, List.of())).toList())
                .interactionFlags(flags)
                .source("Active Doctor-Issued Cross-System Prescriptions")
                .build();
    }

    private PrescriptionDto mapToDto(Prescription p, List<InteractionWarningDto> warnings) {
        return PrescriptionDto.builder()
                .id(p.getId())
                .patientId(p.getPatient().getId())
                .patientName(p.getPatient().getName())
                .doctorId(p.getDoctor().getId())
                .doctorName(p.getDoctor().getName())
                .system(p.getSystem())
                .status(p.getStatus())
                .validUntil(p.getValidUntil())
                .followupDate(p.getFollowupDate())
                .followupType(p.getFollowupType())
                .notes(p.getNotes())
                .items(p.getItems().stream().map(i -> PrescriptionItemDto.builder()
                        .id(i.getId())
                        .drug(i.getDrugName())
                        .dose(i.getDose())
                        .frequency(i.getFrequency())
                        .dosesPerDay(i.getDosesPerDay())
                        .durationDays(i.getDurationDays())
                        .totalQuantity(i.getTotalQuantity())
                        .remainingQuantity(i.getRemainingQuantity())
                        .refillAllowed(i.getRefillAllowed())
                        .instructions(i.getInstructions())
                        .build()).toList())
                .warnings(warnings)
                .createdAt(p.getCreatedAt())
                .build();
    }
}
