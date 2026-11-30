package com.careloop.backend.admin.service;

import com.careloop.backend.admin.dto.*;
import com.careloop.backend.admin.model.AiApproval;
import com.careloop.backend.admin.model.BillingTariff;
import com.careloop.backend.admin.model.HealthTip;
import com.careloop.backend.admin.repository.AiApprovalRepository;
import com.careloop.backend.admin.repository.BillingTariffRepository;
import com.careloop.backend.admin.repository.HealthTipRepository;
import com.careloop.backend.appointment.model.Appointment;
import com.careloop.backend.appointment.model.AppointmentStatus;
import com.careloop.backend.appointment.repository.AppointmentRepository;
import com.careloop.backend.audit.repository.AuditLogRepository;
import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.BusinessRuleException;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.consent.repository.ConsentRepository;
import com.careloop.backend.followup.model.Followup;
import com.careloop.backend.followup.model.FollowupStatus;
import com.careloop.backend.followup.repository.FollowupRepository;
import com.careloop.backend.intake.model.BriefDecision;
import com.careloop.backend.intake.model.DoctorBriefLine;
import com.careloop.backend.intake.repository.DoctorBriefLineRepository;
import com.careloop.backend.notification.repository.NotificationRepository;
import com.careloop.backend.notification.service.NotificationService;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.refill.repository.RefillRequestRepository;
import com.careloop.backend.task.model.TaskPriority;
import com.careloop.backend.task.model.TaskStatus;
import com.careloop.backend.task.repository.TaskRepository;
import com.careloop.backend.task.service.TaskService;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AdminOperationsService {

    private static final List<String> PROMO_KEYWORDS = List.of(
            "offer", "discount", "promo", "sale", "coupon", "cashback", "% off", "package deal"
    );

    private final HealthTipRepository healthTipRepository;
    private final AiApprovalRepository aiApprovalRepository;
    private final BillingTariffRepository billingTariffRepository;
    private final AppointmentRepository appointmentRepository;
    private final FollowupRepository followupRepository;
    private final RefillRequestRepository refillRequestRepository;
    private final NotificationRepository notificationRepository;
    private final TaskRepository taskRepository;
    private final DoctorBriefLineRepository briefLineRepository;
    private final AuditLogRepository auditLogRepository;
    private final PatientRepository patientRepository;
    private final ConsentRepository consentRepository;
    private final UserRepository userRepository;
    private final TaskService taskService;
    private final NotificationService notificationService;
    private final AuditService auditService;

    public List<HealthTipDto> listHealthTips(String conditionTag) {
        List<HealthTip> tips = (conditionTag != null && !conditionTag.isBlank())
                ? healthTipRepository.findByConditionTagIgnoreCaseOrderByTemplateCodeAsc(conditionTag.trim())
                : healthTipRepository.findAllByOrderByTemplateCodeAsc();
        return tips.stream().map(this::mapHealthTip).toList();
    }

    public AdminDashboardDto getDashboard() {
        List<Appointment> appointments = appointmentRepository.findAll();
        long missedVisits = appointments.stream()
                .filter(a -> a.getStatus() == AppointmentStatus.MISSED)
                .count();

        List<Followup> followups = followupRepository.findAll();
        long completedFollowups = followups.stream()
                .filter(f -> f.getStatus() == FollowupStatus.COMPLETED)
                .count();
        double completionRate = followups.isEmpty()
                ? 0.0
                : Math.round((completedFollowups * 1000.0) / followups.size()) / 10.0;

        List<DoctorBriefLine> briefLines = briefLineRepository.findAll();
        long decidedLines = briefLines.stream()
                .filter(l -> l.getDecision() != BriefDecision.PENDING)
                .count();
        long overriddenLines = briefLines.stream()
                .filter(l -> l.getDecision() == BriefDecision.EDITED || l.getDecision() == BriefDecision.REJECTED)
                .count();
        double overrideRate = decidedLines == 0
                ? 0.0
                : Math.round((overriddenLines * 1000.0) / decidedLines) / 10.0;

        long pendingApprovals = aiApprovalRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(a -> "PENDING".equalsIgnoreCase(a.getStatus()))
                .count();

        return AdminDashboardDto.builder()
                .totalAppointments(appointments.size())
                .missedVisitsCount(missedVisits)
                .totalFollowups(followups.size())
                .completedFollowups(completedFollowups)
                .followupCompletionRatePercent(completionRate)
                .refillRequestsCount(refillRequestRepository.count())
                .remindersDeliveredCount(notificationRepository.count())
                .openTasksCount(taskRepository.findByStatusOrderByCreatedAtDesc(TaskStatus.OPEN).size())
                .pendingAiApprovalsCount(pendingApprovals)
                .aiOverrideRatePercent(overrideRate)
                .build();
    }

    public List<AiApprovalDto> listAiApprovals() {
        return aiApprovalRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(this::mapAiApproval)
                .toList();
    }

    @Transactional
    public AiApprovalDto decideAiApproval(
            String email, UUID approvalId, DecideAiApprovalRequest request, String ipAddress) {
        User actor = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        AiApproval approval = aiApprovalRepository.findById(approvalId)
                .orElseThrow(() -> new ResourceNotFoundException("AI approval item not found"));

        String normalized = request.getDecision().trim().toUpperCase(Locale.ROOT);
        if (!List.of("APPROVE", "EDIT", "REJECT").contains(normalized)) {
            throw new BusinessRuleException("Decision must be APPROVE, EDIT, or REJECT.");
        }
        if ("EDIT".equals(normalized) && (request.getEditedAction() == null || request.getEditedAction().isBlank())) {
            throw new BusinessRuleException("editedAction is required when decision is EDIT.");
        }

        String nextStatus = switch (normalized) {
            case "APPROVE" -> "APPROVED";
            case "EDIT" -> "EDITED";
            default -> "REJECTED";
        };
        approval.setStatus(nextStatus);
        if ("EDIT".equals(normalized)) {
            approval.setEditedAction(request.getEditedAction().trim());
        }
        approval.setReviewedBy(email);
        approval.setReviewedAt(OffsetDateTime.now());
        aiApprovalRepository.save(approval);

        if ("APPROVED".equals(nextStatus) || "EDITED".equals(nextStatus)) {
            Patient targetPatient = resolveTargetPatient(approval);
            if (targetPatient != null) {
                String actionText = approval.getEditedAction() != null
                        ? approval.getEditedAction()
                        : approval.getProposedAction();
                taskService.createSystemTask(
                        targetPatient,
                        "Staff-approved AI proposal: " + approval.getTitle() + " (" + actionText + ")",
                        TaskPriority.ROUTINE,
                        "ADMIN",
                        "AI_APPROVAL",
                        approval.getId(),
                        email,
                        actor.getRoleId(),
                        ipAddress
                );
            }
        }

        auditService.log(email, actor.getRoleId(), "AI_APPROVAL_" + nextStatus,
                "AiApproval:" + approvalId, ipAddress);
        return mapAiApproval(approval);
    }

    public List<PermissionMatrixItemDto> getPermissionsMatrix() {
        return List.of(
                PermissionMatrixItemDto.builder()
                        .role("PATIENT")
                        .allowedTools(List.of("patient.self.read", "appointment.self.manage", "intake.self.submit",
                                "dose.self.log", "refill.self.request", "assistant.hospital_qa", "consent.self.update"))
                        .blockedTools(List.of("prescription.create", "patient.other.read", "breach.write", "audit.read"))
                        .enforcementRule("Ownership checks on every patient endpoint; reminders & recording obey consent.")
                        .build(),
                PermissionMatrixItemDto.builder()
                        .role("DOCTOR")
                        .allowedTools(List.of("patient.assigned.read", "brief.read_review", "prescription.own_system.create",
                                "interaction.check", "refill.doctor_reauthorize", "cross_system.consented.read"))
                        .blockedTools(List.of("prescription.other_system.create", "patient.unassigned.read", "pharmacy.dispense"))
                        .enforcementRule("Cannot prescribe outside doctor's system (ALLOPATHY/AYURVEDA); unassigned patient reads return 403.")
                        .build(),
                PermissionMatrixItemDto.builder()
                        .role("PHARMACIST")
                        .allowedTools(List.of("refill.queue.read", "refill.approve_query_reject", "refill.stock.toggle",
                                "refill.dispense.update", "interaction.check"))
                        .blockedTools(List.of("prescription.create", "brief.read", "patient.delete", "breach.write"))
                        .enforcementRule("Cannot alter doctor prescription content; cannot approve/dispense out-of-stock items.")
                        .build(),
                PermissionMatrixItemDto.builder()
                        .role("ADMIN")
                        .allowedTools(List.of("calendar.queue.manage", "followup.overdue.manage", "task.manage",
                                "ai_approval.decide", "breach.manage", "billing.check", "audit.read", "fhir.export"))
                        .blockedTools(List.of("prescription.create", "clinical.diagnose"))
                        .enforcementRule("Reception/coordinator actions are audited; AI outreach requires human approval.")
                        .build(),
                PermissionMatrixItemDto.builder()
                        .role("WALK_IN")
                        .allowedTools(List.of("walkin.symptom_triage", "appointment.teleconsult.book", "assistant.hospital_qa",
                                "refill.partners.list", "consent.self.update"))
                        .blockedTools(List.of("prescription.create", "patient.other.read", "audit.read"))
                        .enforcementRule("Symptom chat only suggests department and screens emergencies; never diagnoses.")
                        .build()
        );
    }

    @Transactional
    public ReminderSimulationResponse simulateReminder(
            String email, ReminderSimulationRequest request, String ipAddress) {
        User actor = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Patient patient = patientRepository.findById(request.getPatientId())
                .orElseThrow(() -> new ResourceNotFoundException("Patient not found"));

        String channel = request.getChannel().trim().toUpperCase(Locale.ROOT);
        if (!"CARE".equals(channel) && !"MARKETING".equals(channel)) {
            throw new BusinessRuleException("Channel must be CARE or MARKETING.");
        }

        String lowerMsg = request.getMessage().toLowerCase(Locale.ROOT);
        if ("CARE".equals(channel)) {
            boolean containsPromo = PROMO_KEYWORDS.stream().anyMatch(lowerMsg::contains);
            if (containsPromo) {
                auditService.log(email, actor.getRoleId(), "REMINDER_SIM_CARE_BLOCKED_PROMO",
                        "Patient:" + patient.getId(), ipAddress);
                return ReminderSimulationResponse.builder()
                        .patientId(patient.getId())
                        .channel("CARE")
                        .delivered(false)
                        .reason("Blocked: promotional or offer content is prohibited in the CARE utility channel.")
                        .policyRule("CARE channel strictly carries clinical follow-ups, doses, and visit reminders.")
                        .build();
            }

            boolean consentReminders = consentRepository.findByPatient(patient)
                    .map(Consent::isReminders)
                    .orElse(true);
            if (!consentReminders) {
                auditService.log(email, actor.getRoleId(), "REMINDER_SIM_CARE_NO_CONSENT",
                        "Patient:" + patient.getId(), ipAddress);
                return ReminderSimulationResponse.builder()
                        .patientId(patient.getId())
                        .channel("CARE")
                        .delivered(false)
                        .reason("Suppressed: patient has turned OFF reminders consent.")
                        .policyRule("Consent center reminders switch gates CARE utility delivery.")
                        .build();
            }

            notificationService.sendReminderIfConsented(
                    patient,
                    "Hospital care reminder",
                    request.getMessage(),
                    email,
                    actor.getRoleId(),
                    ipAddress
            );
            return ReminderSimulationResponse.builder()
                    .patientId(patient.getId())
                    .channel("CARE")
                    .delivered(true)
                    .reason("Delivered via CARE utility channel with active patient reminders consent.")
                    .policyRule("CARE channel separated from marketing; consent verified.")
                    .build();
        }

        // MARKETING channel
        if (!request.isMarketingOptIn()) {
            auditService.log(email, actor.getRoleId(), "REMINDER_SIM_MARKETING_BLOCKED_NO_OPTIN",
                    "Patient:" + patient.getId(), ipAddress);
            return ReminderSimulationResponse.builder()
                    .patientId(patient.getId())
                    .channel("MARKETING")
                    .delivered(false)
                    .reason("Blocked: MARKETING channel requires explicit marketingOptIn = true.")
                    .policyRule("Marketing messages are isolated from CARE reminders and require explicit opt-in.")
                    .build();
        }

        auditService.log(email, actor.getRoleId(), "REMINDER_SIM_MARKETING_SENT",
                "Patient:" + patient.getId(), ipAddress);
        return ReminderSimulationResponse.builder()
                .patientId(patient.getId())
                .channel("MARKETING")
                .delivered(true)
                .reason("Simulated delivery on isolated MARKETING channel with explicit marketingOptIn.")
                .policyRule("Kept strictly separate from clinical care reminders.")
                .build();
    }

    public BillingCheckResponse checkBilling(String email, BillingCheckRequest request, String ipAddress) {
        User actor = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        List<BillingCheckResponse.BillingCheckLineResult> results = new ArrayList<>();
        BigDecimal totalBilled = BigDecimal.ZERO;
        BigDecimal totalExpected = BigDecimal.ZERO;
        boolean hasDiscrepancy = false;

        for (BillingCheckRequest.BillingLineItemInput item : request.getItems()) {
            String code = item.getServiceCode().trim().toUpperCase(Locale.ROOT);
            BigDecimal billed = item.getBilledAmount();
            totalBilled = totalBilled.add(billed);

            BillingTariff tariff = billingTariffRepository.findByServiceCodeIgnoreCase(code).orElse(null);
            if (tariff == null) {
                hasDiscrepancy = true;
                results.add(BillingCheckResponse.BillingCheckLineResult.builder()
                        .serviceCode(code)
                        .serviceName("Unknown service code")
                        .billedAmount(billed)
                        .standardAmount(BigDecimal.ZERO)
                        .variance(billed)
                        .status("UNKNOWN_CODE")
                        .note("Service code not found in fixed hospital price list.")
                        .build());
                continue;
            }

            BigDecimal standard = tariff.getStandardAmount();
            totalExpected = totalExpected.add(standard);
            BigDecimal variance = billed.subtract(standard);
            int cmp = variance.compareTo(BigDecimal.ZERO);
            String status = cmp == 0 ? "MATCH" : (cmp > 0 ? "OVERCHARGED" : "UNDERCHARGED");
            if (cmp != 0) {
                hasDiscrepancy = true;
            }
            String note = switch (status) {
                case "MATCH" -> "Matches fixed hospital tariff.";
                case "OVERCHARGED" -> "Exceeds fixed tariff by " + variance + ".";
                default -> "Lower than fixed tariff by " + variance.abs() + ".";
            };
            results.add(BillingCheckResponse.BillingCheckLineResult.builder()
                    .serviceCode(tariff.getServiceCode())
                    .serviceName(tariff.getServiceName())
                    .billedAmount(billed)
                    .standardAmount(standard)
                    .variance(variance)
                    .status(status)
                    .note(note)
                    .build());
        }

        auditService.log(email, actor.getRoleId(), "BILLING_TARIFF_CHECK", "BillingCheck", ipAddress);
        return BillingCheckResponse.builder()
                .totalBilled(totalBilled)
                .totalExpected(totalExpected)
                .totalVariance(totalBilled.subtract(totalExpected))
                .overallStatus(hasDiscrepancy ? "DISCREPANCY_FOUND" : "MATCH")
                .results(results)
                .build();
    }

    public List<BillingTariff> listTariffs() {
        return billingTariffRepository.findAllByOrderByServiceCodeAsc();
    }

    public LiveEventsSummaryDto getLiveEventsSummary() {
        long pendingApprovals = aiApprovalRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(a -> "PENDING".equalsIgnoreCase(a.getStatus()))
                .count();
        return LiveEventsSummaryDto.builder()
                .serverTimestamp(OffsetDateTime.now())
                .appointmentsCount(appointmentRepository.count())
                .openTasksCount(taskRepository.findByStatusOrderByCreatedAtDesc(TaskStatus.OPEN).size())
                .refillRequestsCount(refillRequestRepository.count())
                .overdueFollowupsCount(followupRepository.findByStatusOrderByDueDateAsc(FollowupStatus.OVERDUE).size())
                .pendingAiApprovalsCount(pendingApprovals)
                .auditEventsCount(auditLogRepository.count())
                .build();
    }

    private Patient resolveTargetPatient(AiApproval approval) {
        if (approval.getPatientId() != null) {
            return patientRepository.findById(approval.getPatientId()).orElse(null);
        }
        return patientRepository.findAll().stream()
                .filter(p -> p.getName().equalsIgnoreCase(approval.getPatientName()))
                .findFirst()
                .orElse(null);
    }

    private HealthTipDto mapHealthTip(HealthTip tip) {
        return HealthTipDto.builder()
                .id(tip.getId())
                .templateCode(tip.getTemplateCode())
                .title(tip.getTitle())
                .body(tip.getBody())
                .category(tip.getCategory())
                .conditionTag(tip.getConditionTag())
                .approvedBy(tip.getApprovedBy())
                .build();
    }

    private AiApprovalDto mapAiApproval(AiApproval a) {
        return AiApprovalDto.builder()
                .id(a.getId())
                .title(a.getTitle())
                .proposedAction(a.getProposedAction())
                .patientId(a.getPatientId())
                .patientName(a.getPatientName())
                .sourceTemplate(a.getSourceTemplate())
                .status(a.getStatus())
                .editedAction(a.getEditedAction())
                .reviewedBy(a.getReviewedBy())
                .reviewedAt(a.getReviewedAt())
                .build();
    }
}
