package com.careloop.backend.refill.service;

import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.BusinessRuleException;
import com.careloop.backend.common.exception.ConflictException;
import com.careloop.backend.common.exception.ConsentRequiredException;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.consent.repository.ConsentRepository;
import com.careloop.backend.doctor.model.Doctor;
import com.careloop.backend.doctor.repository.DoctorRepository;
import com.careloop.backend.notification.service.NotificationService;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.prescription.dto.InteractionWarningDto;
import com.careloop.backend.prescription.model.Prescription;
import com.careloop.backend.prescription.model.PrescriptionItem;
import com.careloop.backend.prescription.model.PrescriptionStatus;
import com.careloop.backend.prescription.repository.PrescriptionItemRepository;
import com.careloop.backend.prescription.repository.PrescriptionRepository;
import com.careloop.backend.prescription.service.DrugInteractionService;
import com.careloop.backend.refill.dto.*;
import com.careloop.backend.refill.model.RefillRequest;
import com.careloop.backend.refill.model.RefillStatus;
import com.careloop.backend.refill.repository.RefillRequestRepository;
import com.careloop.backend.task.model.TaskPriority;
import com.careloop.backend.task.service.TaskService;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class RefillService {

    private static final List<RefillStatus> OPEN_REFILL_STATUSES =
            List.of(RefillStatus.REQUESTED, RefillStatus.ASK_DOCTOR, RefillStatus.APPROVED, RefillStatus.READY);

    private final RefillRequestRepository refillRepository;
    private final PrescriptionItemRepository itemRepository;
    private final PrescriptionRepository prescriptionRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final UserRepository userRepository;
    private final ConsentRepository consentRepository;
    private final DrugInteractionService interactionService;
    private final TaskService taskService;
    private final NotificationService notificationService;
    private final AuditService auditService;

    @Transactional
    public RefillRequestDto requestRefill(String patientEmail, CreateRefillRequest request, String ipAddress) {
        User user = getUser(patientEmail);
        Patient patient = patientRepository.findByUser(user)
                .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));

        PrescriptionItem item = itemRepository.findById(request.getPrescriptionItemId())
                .orElseThrow(() -> new ResourceNotFoundException("Prescription item not found"));

        Prescription prescription = item.getPrescription();
        if (!prescription.getPatient().getId().equals(patient.getId())) {
            throw new AccessDeniedException("You can only request refills for your own prescriptions.");
        }

        if (prescription.getStatus() != PrescriptionStatus.ACTIVE) {
            throw new BusinessRuleException("Refills are only allowed for ACTIVE prescriptions.");
        }

        if (!item.isRefillAllowed()) {
            throw new BusinessRuleException("Refill is not allowed for this medicine.");
        }

        if (prescription.getValidUntil().isBefore(LocalDate.now())) {
            throw new BusinessRuleException("Prescription has expired; please consult your doctor.");
        }

        if (refillRepository.existsByPrescriptionItemIdAndStatusIn(item.getId(), OPEN_REFILL_STATUSES)) {
            throw new ConflictException("An active refill request already exists for this medicine.");
        }

        List<InteractionWarningDto> warnings = computeWarningsForItem(patient.getId(), item.getDrugName());
        String summary = warnings.stream()
                .map(w -> w.getSeverity() + ": " + w.getDrugA() + " + " + w.getDrugB())
                .reduce((a, b) -> a + "; " + b)
                .orElse("");

        RefillRequest refill = RefillRequest.builder()
                .patient(patient)
                .prescriptionItem(item)
                .medicineName(item.getDrugName())
                .status(RefillStatus.REQUESTED)
                .dispensing("Not dispensed")
                .quantity(request.getQuantity())
                .stock(true)
                .preferredPharmacy(request.getPreferredPharmacy())
                .interactionWarnings(summary)
                .build();
        refillRepository.save(refill);

        auditService.log(patientEmail, user.getRoleId(), "REQUEST_REFILL", "RefillRequest:" + refill.getId(), ipAddress);
        return mapToDto(refill, warnings);
    }

    public List<RefillRequestDto> getMyRefills(String patientEmail) {
        User user = getUser(patientEmail);
        Patient patient = patientRepository.findByUser(user)
                .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));
        return refillRepository.findByPatientIdOrderByCreatedAtDesc(patient.getId()).stream()
                .map(r -> mapToDto(r, computeWarnings(r)))
                .toList();
    }

    public List<RefillRequestDto> getPharmacistQueue() {
        return refillRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(r -> isPharmacyConsented(r.getPatient()))
                .map(r -> mapToDto(r, computeWarnings(r)))
                .toList();
    }

    public List<PartnerPharmacyDto> getPartnerPharmacies() {
        return List.of(
                PartnerPharmacyDto.builder()
                        .id("janatha")
                        .name("Janatha Pharmacy")
                        .address("4th Block, Jayanagar, Bengaluru")
                        .distance("0.8 km")
                        .licensed(true)
                        .inStock(true)
                        .note("Patient may choose any pharmacy; no commissions or exclusive lock-in.")
                        .build(),
                PartnerPharmacyDto.builder()
                        .id("apollo-jayanagar")
                        .name("Apollo Pharmacy, Jayanagar")
                        .address("9th Main Road, Bengaluru")
                        .distance("1.2 km")
                        .licensed(true)
                        .inStock(true)
                        .note("Patient may choose any pharmacy; no commissions or exclusive lock-in.")
                        .build(),
                PartnerPharmacyDto.builder()
                        .id("medplus-jpnagar")
                        .name("MedPlus, JP Nagar")
                        .address("24th Main Road, Bengaluru")
                        .distance("1.8 km")
                        .licensed(true)
                        .inStock(true)
                        .note("Patient may choose any pharmacy; no commissions or exclusive lock-in.")
                        .build()
        );
    }

    public RefillRequestDto getRefillForStaff(String actorEmail, UUID refillId) {
        User actor = getUser(actorEmail);
        RefillRequest refill = refillRepository.findById(refillId)
                .orElseThrow(() -> new ResourceNotFoundException("Refill request not found"));

        if ("PHARMACIST".equalsIgnoreCase(actor.getRoleId())) {
            requirePharmacyConsent(refill.getPatient());
        } else if ("DOCTOR".equalsIgnoreCase(actor.getRoleId())) {
            verifyDoctorOwnsRefill(actorEmail, refill);
        } else if (!"ADMIN".equalsIgnoreCase(actor.getRoleId())) {
            throw new AccessDeniedException("Access denied");
        }

        return mapToDto(refill, computeWarnings(refill));
    }

    @Transactional
    public RefillRequestDto pharmacistReview(
            String pharmacistEmail, UUID refillId, PharmacistReviewRequest request, String ipAddress) {
        User pharmacist = getUser(pharmacistEmail);
        RefillRequest refill = refillRepository.findById(refillId)
                .orElseThrow(() -> new ResourceNotFoundException("Refill request not found"));

        requirePharmacyConsent(refill.getPatient());

        if (refill.getStatus() != RefillStatus.REQUESTED) {
            throw new BusinessRuleException("Pharmacist can only review refill requests in REQUESTED status.");
        }

        switch (request.getDecision()) {
            case APPROVE -> {
                if (refill.isDoctorReauthRequired() && !refill.isDoctorReauthorized()) {
                    throw new BusinessRuleException("Doctor re-authorization is required before pharmacy approval.");
                }
                if (!refill.isStock()) {
                    throw new BusinessRuleException("Cannot approve refill while medicine stock is marked unavailable.");
                }
                refill.setStatus(RefillStatus.APPROVED);
                refill.setReason(request.getReason());
                auditService.log(pharmacistEmail, pharmacist.getRoleId(), "APPROVE_REFILL",
                        "RefillRequest:" + refillId, ipAddress);
            }
            case ASK_DOCTOR -> {
                if (request.getReason() == null || request.getReason().isBlank()) {
                    throw new BusinessRuleException("A reason is required when escalating to the doctor.");
                }
                refill.setStatus(RefillStatus.ASK_DOCTOR);
                refill.setDoctorReauthRequired(true);
                refill.setDoctorReauthorized(false);
                refill.setReason(request.getReason());
                taskService.createSystemTask(
                        refill.getPatient(),
                        "Pharmacist requests doctor re-authorization for " + refill.getMedicineName() + ": " + request.getReason(),
                        TaskPriority.HIGH,
                        "DOCTOR",
                        "REFILL_ASK_DOCTOR",
                        refill.getId(),
                        pharmacistEmail,
                        pharmacist.getRoleId(),
                        ipAddress
                );
                auditService.log(pharmacistEmail, pharmacist.getRoleId(), "ASK_DOCTOR_REFILL",
                        "RefillRequest:" + refillId, ipAddress);
            }
            case REJECT -> {
                if (request.getReason() == null || request.getReason().isBlank()) {
                    throw new BusinessRuleException("A rejection reason is required.");
                }
                refill.setStatus(RefillStatus.REJECTED);
                refill.setReason(request.getReason());
                auditService.log(pharmacistEmail, pharmacist.getRoleId(), "REJECT_REFILL",
                        "RefillRequest:" + refillId, ipAddress);
            }
        }

        refill.setReviewedBy(pharmacist);
        refillRepository.save(refill);

        notificationService.sendDirectNotice(refill.getPatient().getUser(),
                "Refill update: " + refill.getMedicineName(),
                "Status updated to " + refill.getStatus().name() + ".");

        return mapToDto(refill, computeWarnings(refill));
    }

    @Transactional
    public RefillRequestDto doctorReauthorize(
            String doctorEmail, UUID refillId, DoctorReauthRequest request, String ipAddress) {
        RefillRequest refill = refillRepository.findById(refillId)
                .orElseThrow(() -> new ResourceNotFoundException("Refill request not found"));

        verifyDoctorOwnsRefill(doctorEmail, refill);

        if (refill.getStatus() != RefillStatus.ASK_DOCTOR && refill.getStatus() != RefillStatus.REQUESTED) {
            throw new BusinessRuleException("Doctor review is only valid when status is ASK_DOCTOR or REQUESTED.");
        }

        if (request.getEditedDose() != null && !request.getEditedDose().isBlank() && refill.getPrescriptionItem() != null) {
            PrescriptionItem item = refill.getPrescriptionItem();
            item.setDose(request.getEditedDose().trim());
            itemRepository.save(item);
        }

        if (Boolean.TRUE.equals(request.getApproved())) {
            refill.setDoctorReauthorized(true);
            refill.setStatus(RefillStatus.APPROVED);
            refill.setReason(request.getReason() != null ? request.getReason() : "Doctor reviewed and approved refill");
            auditService.log(doctorEmail, "DOCTOR", "APPROVE_REFILL_REAUTH", "RefillRequest:" + refillId, ipAddress);
        } else {
            if (request.getReason() == null || request.getReason().isBlank()) {
                throw new BusinessRuleException("Reason is required when doctor rejects a refill.");
            }
            refill.setDoctorReauthorized(false);
            refill.setStatus(RefillStatus.REJECTED);
            refill.setReason(request.getReason());
            auditService.log(doctorEmail, "DOCTOR", "REJECT_REFILL_REAUTH", "RefillRequest:" + refillId, ipAddress);
        }

        refillRepository.save(refill);
        notificationService.sendDirectNotice(refill.getPatient().getUser(),
                "Refill review complete",
                refill.getMedicineName() + " refill is now " + refill.getStatus().name() + ".");

        return mapToDto(refill, computeWarnings(refill));
    }

    @Transactional
    public RefillRequestDto updateStockAvailability(
            String pharmacistEmail, UUID refillId, StockToggleRequest request, String ipAddress) {
        User pharmacist = getUser(pharmacistEmail);
        RefillRequest refill = refillRepository.findById(refillId)
                .orElseThrow(() -> new ResourceNotFoundException("Refill request not found"));

        requirePharmacyConsent(refill.getPatient());

        refill.setStock(Boolean.TRUE.equals(request.getInStock()));
        refillRepository.save(refill);

        auditService.log(pharmacistEmail, pharmacist.getRoleId(),
                "UPDATE_REFILL_STOCK_" + (refill.isStock() ? "IN_STOCK" : "OUT_OF_STOCK"),
                "RefillRequest:" + refillId, ipAddress);

        return mapToDto(refill, computeWarnings(refill));
    }

    @Transactional
    public RefillRequestDto updateDispensing(
            String pharmacistEmail, UUID refillId, UpdateDispensingRequest request, String ipAddress) {
        User pharmacist = getUser(pharmacistEmail);
        RefillRequest refill = refillRepository.findById(refillId)
                .orElseThrow(() -> new ResourceNotFoundException("Refill request not found"));

        requirePharmacyConsent(refill.getPatient());

        if (!refill.isStock()) {
            throw new BusinessRuleException("Cannot dispense when item is marked out of stock.");
        }

        RefillStatus target = request.getStatus();
        if (target != RefillStatus.READY && target != RefillStatus.PICKED_UP && target != RefillStatus.DELIVERY) {
            throw new BusinessRuleException("Dispensing status must be READY, PICKED_UP, or DELIVERY.");
        }

        if (refill.getStatus() != RefillStatus.APPROVED && refill.getStatus() != RefillStatus.READY) {
            throw new BusinessRuleException("Refill must be APPROVED or READY before updating dispensing status.");
        }

        if (target == RefillStatus.PICKED_UP || target == RefillStatus.DELIVERY) {
            if (refill.getPrescriptionItem() != null) {
                PrescriptionItem item = refill.getPrescriptionItem();
                int updatedRemaining = Math.max(0, item.getRemainingQuantity() - refill.getQuantity());
                item.setRemainingQuantity(updatedRemaining);
                itemRepository.save(item);
            }
        }

        refill.setStatus(target);
        refill.setDispensing(target.name());
        refillRepository.save(refill);

        auditService.log(pharmacistEmail, pharmacist.getRoleId(), "DISPENSE_" + target.name(),
                "RefillRequest:" + refillId, ipAddress);

        return mapToDto(refill, computeWarnings(refill));
    }

    private void verifyDoctorOwnsRefill(String doctorEmail, RefillRequest refill) {
        Doctor doctor = doctorRepository.findByUserEmail(doctorEmail)
                .orElseThrow(() -> new ResourceNotFoundException("Doctor profile not found"));
        if (refill.getPrescriptionItem() == null
                || !refill.getPrescriptionItem().getPrescription().getDoctor().getId().equals(doctor.getId())) {
            throw new AccessDeniedException("Only the prescribing doctor can re-authorize or edit this refill.");
        }
    }

    private boolean isPharmacyConsented(Patient patient) {
        return consentRepository.findByPatient(patient)
                .map(Consent::isPharmacy)
                .orElse(true);
    }

    private void requirePharmacyConsent(Patient patient) {
        if (!isPharmacyConsented(patient)) {
            throw new ConsentRequiredException("Patient has disabled pharmacy sharing consent.");
        }
    }

    private List<InteractionWarningDto> computeWarnings(RefillRequest refill) {
        if (refill.getPrescriptionItem() == null) {
            return List.of();
        }
        return computeWarningsForItem(refill.getPatient().getId(), refill.getPrescriptionItem().getDrugName());
    }

    private List<InteractionWarningDto> computeWarningsForItem(UUID patientId, String targetDrug) {
        List<String> activeDrugs = prescriptionRepository
                .findByPatientIdAndStatus(patientId, PrescriptionStatus.ACTIVE)
                .stream()
                .flatMap(p -> p.getItems().stream())
                .map(PrescriptionItem::getDrugName)
                .toList();
        return interactionService.checkDrugList(List.of(targetDrug), activeDrugs);
    }

    private User getUser(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private RefillRequestDto mapToDto(RefillRequest r, List<InteractionWarningDto> warnings) {
        PrescriptionItem item = r.getPrescriptionItem();
        Prescription prescription = item != null ? item.getPrescription() : null;

        return RefillRequestDto.builder()
                .id(r.getId())
                .patientId(r.getPatient().getId())
                .patientName(r.getPatient().getName())
                .prescriptionId(prescription != null ? prescription.getId() : null)
                .prescriptionItemId(item != null ? item.getId() : null)
                .medicineName(r.getMedicineName())
                .dose(item != null ? item.getDose() : null)
                .prescriptionStatus(prescription != null ? prescription.getStatus() : null)
                .validUntil(prescription != null ? prescription.getValidUntil() : null)
                .remainingQuantity(item != null ? item.getRemainingQuantity() : 0)
                .requestedQuantity(r.getQuantity())
                .status(r.getStatus())
                .reason(r.getReason())
                .dispensing(r.getDispensing())
                .stock(r.isStock())
                .preferredPharmacy(r.getPreferredPharmacy())
                .doctorReauthRequired(r.isDoctorReauthRequired())
                .doctorReauthorized(r.isDoctorReauthorized())
                .interactionWarnings(warnings)
                .createdAt(r.getCreatedAt())
                .build();
    }
}
