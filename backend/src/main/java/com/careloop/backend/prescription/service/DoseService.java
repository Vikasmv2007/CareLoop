package com.careloop.backend.prescription.service;

import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.BusinessRuleException;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.consent.repository.ConsentRepository;
import com.careloop.backend.notification.service.NotificationService;
import com.careloop.backend.patient.model.FamilyHelper;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.FamilyHelperRepository;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.prescription.dto.DoseLogDto;
import com.careloop.backend.prescription.dto.LogDoseRequest;
import com.careloop.backend.prescription.model.DoseLog;
import com.careloop.backend.prescription.model.DoseStatus;
import com.careloop.backend.prescription.repository.DoseLogRepository;
import com.careloop.backend.task.model.TaskPriority;
import com.careloop.backend.task.service.TaskService;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DoseService {

    private final DoseLogRepository doseLogRepository;
    private final PatientRepository patientRepository;
    private final FamilyHelperRepository familyHelperRepository;
    private final UserRepository userRepository;
    private final ConsentRepository consentRepository;
    private final TaskService taskService;
    private final NotificationService notificationService;
    private final AuditService auditService;

    public List<DoseLogDto> getMyDoses(String email) {
        User user = getUser(email);
        Patient patient = patientRepository.findByUser(user)
                .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));

        return doseLogRepository.findByPatientIdOrderByScheduledAtAsc(patient.getId()).stream()
                .map(d -> mapToDto(d, false))
                .toList();
    }

    @Transactional
    public DoseLogDto logDose(String email, UUID doseId, LogDoseRequest request, String ipAddress) {
        User user = getUser(email);
        Patient patient = patientRepository.findByUser(user)
                .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));

        DoseLog doseLog = doseLogRepository.findById(doseId)
                .orElseThrow(() -> new ResourceNotFoundException("Dose schedule entry not found"));

        if (!doseLog.getPatient().getId().equals(patient.getId())) {
            throw new AccessDeniedException("You can only log doses for your own prescriptions.");
        }

        if (request.getStatus() != DoseStatus.TAKEN && request.getStatus() != DoseStatus.MISSED) {
            throw new BusinessRuleException("Dose status must be TAKEN or MISSED.");
        }

        doseLog.setStatus(request.getStatus());
        doseLog.setLoggedAt(OffsetDateTime.now());
        doseLogRepository.save(doseLog);

        auditService.log(email, user.getRoleId(), "LOG_DOSE_" + request.getStatus().name(),
                "DoseLog:" + doseId, ipAddress);

        boolean escalated = false;
        if (request.getStatus() == DoseStatus.MISSED) {
            List<DoseLog> history = doseLogRepository.findByPrescriptionItemIdAndStatusInOrderByScheduledAtDesc(
                    doseLog.getPrescriptionItem().getId(), List.of(DoseStatus.TAKEN, DoseStatus.MISSED));

            int consecutiveMisses = 0;
            for (DoseLog log : history) {
                if (log.getStatus() == DoseStatus.MISSED) {
                    consecutiveMisses++;
                } else {
                    break;
                }
            }

            Optional<Consent> consentOpt = consentRepository.findByPatient(patient);
            boolean remindersOn = consentOpt.map(Consent::isReminders).orElse(true);
            boolean familyOn = consentOpt.map(Consent::isFamily).orElse(false);

            if (consecutiveMisses >= 2 && consecutiveMisses % 2 == 0) {
                String drugName = doseLog.getPrescriptionItem().getDrugName();
                if (remindersOn) {
                    taskService.createSystemTask(
                            patient,
                            "Two missed doses in a row for " + drugName + "; offer a gentle check-in",
                            TaskPriority.ROUTINE,
                            "ADMIN",
                            "MISSED_DOSE_ESCALATION",
                            doseLog.getPrescriptionItem().getId(),
                            "SYSTEM",
                            "SYSTEM",
                            ipAddress
                    );
                    notificationService.sendReminderIfConsented(
                            patient,
                            "Your care team can help",
                            "We noticed two missed doses of " + drugName + ". Please ask staff if your routine is difficult.",
                            "SYSTEM",
                            "SYSTEM",
                            ipAddress
                    );
                    escalated = true;
                }

                if (familyOn) {
                    String helperDisplay = familyHelperRepository.findByPatientId(patient.getId())
                            .map(FamilyHelper::getName)
                            .orElse(patient.getHelperName());
                    if (helperDisplay != null && !helperDisplay.isBlank()) {
                        notificationService.sendDirectNotice(
                                patient.getUser(),
                                "Family helper alert",
                                helperDisplay + " has a consented missed-dose alert for " + drugName + ".");
                        auditService.log("SYSTEM", "SYSTEM", "FAMILY_HELPER_MISSED_DOSE_ALERT",
                                "Patient:" + patient.getId(), ipAddress);
                    }
                }
            }
        }

        return mapToDto(doseLog, escalated);
    }

    private User getUser(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private DoseLogDto mapToDto(DoseLog d, boolean escalated) {
        return DoseLogDto.builder()
                .id(d.getId())
                .prescriptionItemId(d.getPrescriptionItem().getId())
                .drugName(d.getPrescriptionItem().getDrugName())
                .dose(d.getPrescriptionItem().getDose())
                .scheduledAt(d.getScheduledAt())
                .status(d.getStatus())
                .loggedAt(d.getLoggedAt())
                .escalationTriggered(escalated)
                .build();
    }
}
