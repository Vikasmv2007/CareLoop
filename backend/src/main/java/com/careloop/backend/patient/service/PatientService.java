package com.careloop.backend.patient.service;

import com.careloop.backend.appointment.model.Appointment;
import com.careloop.backend.appointment.repository.AppointmentRepository;
import com.careloop.backend.appointment.repository.QueueTokenRepository;
import com.careloop.backend.appointment.repository.WaitlistEntryRepository;
import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.ConsentRequiredException;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.consent.dto.ConsentDto;
import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.consent.repository.ConsentRepository;
import com.careloop.backend.followup.model.Followup;
import com.careloop.backend.followup.repository.FollowupRepository;
import com.careloop.backend.intake.model.DoctorBrief;
import com.careloop.backend.intake.model.IntakeForm;
import com.careloop.backend.intake.repository.DoctorBriefRepository;
import com.careloop.backend.intake.repository.DocumentRepository;
import com.careloop.backend.intake.repository.IntakeFormRepository;
import com.careloop.backend.notification.repository.NotificationRepository;
import com.careloop.backend.patient.dto.FamilyHelperDto;
import com.careloop.backend.patient.dto.PatientDataExportDto;
import com.careloop.backend.patient.dto.PatientProfileDto;
import com.careloop.backend.patient.dto.PatientTimelineDto;
import com.careloop.backend.patient.model.FamilyHelper;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.FamilyHelperRepository;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.prescription.model.Prescription;
import com.careloop.backend.prescription.repository.DoseLogRepository;
import com.careloop.backend.prescription.repository.PrescriptionRepository;
import com.careloop.backend.refill.repository.RefillRequestRepository;
import com.careloop.backend.task.model.Task;
import com.careloop.backend.task.repository.TaskRepository;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
public class PatientService {

    private final PatientRepository patientRepository;
    private final FamilyHelperRepository familyHelperRepository;
    private final UserRepository userRepository;
    private final AppointmentRepository appointmentRepository;
    private final QueueTokenRepository queueTokenRepository;
    private final WaitlistEntryRepository waitlistEntryRepository;
    private final ConsentRepository consentRepository;
    private final IntakeFormRepository intakeFormRepository;
    private final DocumentRepository documentRepository;
    private final DoctorBriefRepository doctorBriefRepository;
    private final PrescriptionRepository prescriptionRepository;
    private final DoseLogRepository doseLogRepository;
    private final RefillRequestRepository refillRequestRepository;
    private final FollowupRepository followupRepository;
    private final TaskRepository taskRepository;
    private final NotificationRepository notificationRepository;
    private final AuditService auditService;

    public PatientProfileDto getPatientProfile(String email) {
        User user = getUser(email);
        Patient patient = getPatient(user);
        return mapToDto(patient);
    }

    @Transactional
    public PatientProfileDto updatePatientProfile(String email, PatientProfileDto dto, String ipAddress) {
        User user = getUser(email);
        Patient patient = getPatient(user);

        patient.setName(dto.getName());
        patient.setAge(dto.getAge());
        patient.setPhone(dto.getPhone());
        patient.setAllergies(dto.getAllergies());
        patient.setConditions(dto.getConditions());
        patient.setRoutine(dto.getRoutine());
        patient.setAbhaId(dto.getAbhaId());
        patient.setHelperName(dto.getHelperName());

        patientRepository.save(patient);
        auditService.log(email, user.getRoleId(), "UPDATE", "Patient", ipAddress);

        return mapToDto(patient);
    }

    public PatientProfileDto getPatientByIdForDoctor(String actorEmail, UUID patientId) {
        User actorUser = getUser(actorEmail);
        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient not found"));

        if ("DOCTOR".equalsIgnoreCase(actorUser.getRoleId())) {
            if (!appointmentRepository.existsByDoctorUserEmailAndPatientId(actorEmail, patientId)) {
                throw new AccessDeniedException("Doctor can only view patients with appointments.");
            }
        } else if ("PHARMACIST".equalsIgnoreCase(actorUser.getRoleId())) {
            boolean pharmacyAllowed = consentRepository.findByPatient(patient)
                    .map(Consent::isPharmacy)
                    .orElse(true);
            if (!pharmacyAllowed) {
                throw new ConsentRequiredException("Patient has disabled pharmacy sharing consent.");
            }
        } else if (!"ADMIN".equalsIgnoreCase(actorUser.getRoleId())) {
            throw new AccessDeniedException("Access denied");
        }

        auditService.log(actorEmail, actorUser.getRoleId(), "READ", "Patient:" + patientId, "0.0.0.0");
        return mapToDto(patient);
    }

    public FamilyHelperDto getMyFamilyHelper(String email) {
        User user = getUser(email);
        Patient patient = getPatient(user);
        boolean familyConsent = consentRepository.findByPatient(patient)
                .map(Consent::isFamily)
                .orElse(false);

        return familyHelperRepository.findByPatientId(patient.getId())
                .map(h -> FamilyHelperDto.builder()
                        .id(h.getId())
                        .name(h.getName())
                        .phone(h.getPhone())
                        .relationship(h.getRelationship())
                        .familyConsentEnabled(familyConsent)
                        .build())
                .orElse(FamilyHelperDto.builder()
                        .name(patient.getHelperName())
                        .phone("")
                        .relationship("Family")
                        .familyConsentEnabled(familyConsent)
                        .build());
    }

    @Transactional
    public FamilyHelperDto upsertFamilyHelper(String email, FamilyHelperDto dto, String ipAddress) {
        User user = getUser(email);
        Patient patient = getPatient(user);

        FamilyHelper helper = familyHelperRepository.findByPatientId(patient.getId())
                .orElseGet(() -> FamilyHelper.builder().patient(patient).build());
        helper.setName(dto.getName().trim());
        helper.setPhone(dto.getPhone().trim());
        helper.setRelationship(dto.getRelationship().trim());
        familyHelperRepository.save(helper);

        patient.setHelperName(helper.getName());
        patientRepository.save(patient);

        boolean familyConsent = consentRepository.findByPatient(patient)
                .map(Consent::isFamily)
                .orElse(false);

        auditService.log(email, user.getRoleId(), "UPSERT_FAMILY_HELPER", "FamilyHelper:" + helper.getId(), ipAddress);

        return FamilyHelperDto.builder()
                .id(helper.getId())
                .name(helper.getName())
                .phone(helper.getPhone())
                .relationship(helper.getRelationship())
                .familyConsentEnabled(familyConsent)
                .build();
    }

    public PatientTimelineDto getPatientTimeline(String actorEmail, UUID patientId, String ipAddress) {
        User actor = getUser(actorEmail);
        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient not found"));

        if ("DOCTOR".equalsIgnoreCase(actor.getRoleId())) {
            if (!appointmentRepository.existsByDoctorUserEmailAndPatientId(actorEmail, patientId)) {
                throw new AccessDeniedException("Doctor can only view timelines for patients with appointments.");
            }
        } else if (!"ADMIN".equalsIgnoreCase(actor.getRoleId())) {
            throw new AccessDeniedException("Only assigned doctors or admins can view the patient timeline.");
        }

        boolean careTeamConsent = consentRepository.findByPatient(patient)
                .map(Consent::isCareTeam)
                .orElse(true);

        List<PatientTimelineDto.TimelineEvent> events = new ArrayList<>();

        for (Appointment a : appointmentRepository.findByPatientIdOrderByAppointmentDateDescSlotAsc(patientId)) {
            events.add(PatientTimelineDto.TimelineEvent.builder()
                    .eventType("APPOINTMENT")
                    .title(a.getDoctor().getName() + " · " + a.getStatus().name())
                    .detail(a.getAppointmentDate() + " at " + a.getSlot() + " (" + a.getMode() + ")")
                    .timestamp(a.getCreatedAt() != null ? a.getCreatedAt().toString() : a.getAppointmentDate().toString())
                    .source("Appointment Schedule")
                    .build());
        }

        for (Prescription p : prescriptionRepository.findByPatientIdOrderByCreatedAtDesc(patientId)) {
            String itemsSummary = p.getItems().stream()
                    .map(i -> i.getDrugName() + " " + i.getDose() + " (" + i.getFrequency() + ")")
                    .reduce((x, y) -> x + ", " + y)
                    .orElse("No medicines");
            events.add(PatientTimelineDto.TimelineEvent.builder()
                    .eventType("PRESCRIPTION")
                    .title(p.getSystem().name() + " Prescription · " + p.getDoctor().getName())
                    .detail(itemsSummary)
                    .timestamp(p.getCreatedAt() != null ? p.getCreatedAt().toString() : "")
                    .source("Doctor Prescription")
                    .build());
        }

        if (careTeamConsent) {
            for (IntakeForm f : intakeFormRepository.findByPatientIdOrderByCreatedAtDesc(patientId)) {
                events.add(PatientTimelineDto.TimelineEvent.builder()
                        .eventType("INTAKE")
                        .title("Pre-Visit Intake")
                        .detail(f.getChiefComplaint() + " (Duration: " + f.getDuration() + ")")
                        .timestamp(f.getCreatedAt() != null ? f.getCreatedAt().toString() : "")
                        .source("Patient Pre-Visit Intake Form")
                        .build());
            }
        }

        for (Followup fu : followupRepository.findByPatientIdOrderByDueDateAsc(patientId)) {
            events.add(PatientTimelineDto.TimelineEvent.builder()
                    .eventType("FOLLOWUP")
                    .title("Follow-up · " + fu.getStatus().name())
                    .detail("Due " + fu.getDueDate() + " (" + fu.getFollowupType() + ")")
                    .timestamp(fu.getCreatedAt() != null ? fu.getCreatedAt().toString() : fu.getDueDate().toString())
                    .source("Follow-up Tracker")
                    .build());
        }

        for (Task t : taskRepository.findByPatientIdOrderByCreatedAtDesc(patientId)) {
            events.add(PatientTimelineDto.TimelineEvent.builder()
                    .eventType("CARE_NOTE")
                    .title("Care Team Task · " + t.getStatus().name())
                    .detail(t.getTitle())
                    .timestamp(t.getCreatedAt() != null ? t.getCreatedAt().toString() : "")
                    .source("Care Team Tasks")
                    .build());
        }

        auditService.log(actorEmail, actor.getRoleId(), "READ_PATIENT_TIMELINE", "Patient:" + patientId, ipAddress);

        return PatientTimelineDto.builder()
                .patientId(patient.getId())
                .patientName(patient.getName())
                .allergies(patient.getAllergies())
                .conditions(patient.getConditions())
                .careTeamConsentEnabled(careTeamConsent)
                .events(events)
                .build();
    }

    public PatientDataExportDto exportMyData(String email, String ipAddress) {
        User user = getUser(email);
        Patient patient = getPatient(user);
        UUID pid = patient.getId();

        Consent consent = consentRepository.findByPatient(patient)
                .orElse(Consent.builder().patient(patient).build());

        ConsentDto consentDto = ConsentDto.builder()
                .reminders(consent.isReminders())
                .recording(consent.isRecording())
                .careTeam(consent.isCareTeam())
                .pharmacy(consent.isPharmacy())
                .family(consent.isFamily())
                .build();

        FamilyHelperDto helperDto = getMyFamilyHelper(email);

        List<Map<String, Object>> appointments = appointmentRepository.findByPatientIdOrderByAppointmentDateDescSlotAsc(pid)
                .stream()
                .map(a -> Map.<String, Object>of(
                        "id", a.getId(),
                        "doctor", a.getDoctor().getName(),
                        "date", a.getAppointmentDate().toString(),
                        "slot", a.getSlot(),
                        "status", a.getStatus().name(),
                        "mode", a.getMode()
                ))
                .toList();

        List<Map<String, Object>> intakes = intakeFormRepository.findByPatientIdOrderByCreatedAtDesc(pid)
                .stream()
                .map(f -> Map.<String, Object>of(
                        "id", f.getId(),
                        "complaint", f.getChiefComplaint(),
                        "duration", f.getDuration(),
                        "allergies", Objects.toString(f.getAllergies(), ""),
                        "medicines", Objects.toString(f.getCurrentMedicines(), ""),
                        "history", Objects.toString(f.getMedicalHistory(), "")
                ))
                .toList();

        List<Map<String, Object>> documents = documentRepository.findByPatientIdOrderByCreatedAtDesc(pid)
                .stream()
                .map(d -> Map.<String, Object>of(
                        "id", d.getId(),
                        "filename", d.getOriginalFilename(),
                        "contentType", d.getContentType(),
                        "sizeBytes", d.getFileSizeBytes()
                ))
                .toList();

        List<Map<String, Object>> prescriptions = prescriptionRepository.findByPatientIdOrderByCreatedAtDesc(pid)
                .stream()
                .map(p -> Map.<String, Object>of(
                        "id", p.getId(),
                        "doctor", p.getDoctor().getName(),
                        "system", p.getSystem().name(),
                        "status", p.getStatus().name(),
                        "validUntil", p.getValidUntil().toString(),
                        "drugs", p.getItems().stream().map(i -> i.getDrugName() + " " + i.getDose()).toList()
                ))
                .toList();

        List<Map<String, Object>> refills = refillRequestRepository.findByPatientIdOrderByCreatedAtDesc(pid)
                .stream()
                .map(r -> Map.<String, Object>of(
                        "id", r.getId(),
                        "medicine", r.getMedicineName(),
                        "status", r.getStatus().name(),
                        "quantity", r.getQuantity()
                ))
                .toList();

        List<Map<String, Object>> followups = followupRepository.findByPatientIdOrderByDueDateAsc(pid)
                .stream()
                .map(fu -> Map.<String, Object>of(
                        "id", fu.getId(),
                        "dueDate", fu.getDueDate().toString(),
                        "status", fu.getStatus().name(),
                        "type", fu.getFollowupType()
                ))
                .toList();

        List<Map<String, Object>> notifications = notificationRepository.findByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(n -> Map.<String, Object>of(
                        "id", n.getId(),
                        "title", n.getTitle(),
                        "body", n.getBody(),
                        "read", n.isRead()
                ))
                .toList();

        auditService.log(email, user.getRoleId(), "EXPORT_MY_DATA", "Patient:" + pid, ipAddress);

        return PatientDataExportDto.builder()
                .exportedAt(OffsetDateTime.now())
                .patient(mapToDto(patient))
                .consents(consentDto)
                .familyHelper(helperDto)
                .appointments(appointments)
                .intakes(intakes)
                .documents(documents)
                .prescriptions(prescriptions)
                .refills(refills)
                .followups(followups)
                .notifications(notifications)
                .build();
    }

    @Transactional
    public Map<String, Object> exportFhirBundle(String actorEmail, UUID targetPatientId, String ipAddress) {
        User actor = getUser(actorEmail);
        Patient patient;
        if (targetPatientId == null) {
            patient = getPatient(actor);
        } else {
            patient = patientRepository.findById(targetPatientId)
                    .orElseThrow(() -> new ResourceNotFoundException("Patient not found"));
            if (!"ADMIN".equalsIgnoreCase(actor.getRoleId())
                    && !patient.getUser().getId().equals(actor.getId())) {
                throw new AccessDeniedException("Only the patient or an admin can export FHIR records.");
            }
        }

        List<Map<String, Object>> entries = new ArrayList<>();
        entries.add(Map.of(
                "resource", Map.of(
                        "resourceType", "Patient",
                        "id", patient.getId().toString(),
                        "identifier", List.of(Map.of(
                                "system", "https://healthid.ndhm.gov.in",
                                "value", Objects.toString(patient.getAbhaId(), "UNLINKED")
                        )),
                        "name", List.of(Map.of("text", patient.getName())),
                        "telecom", List.of(Map.of("system", "phone", "value", patient.getPhone()))
                )
        ));

        if (patient.getAllergies() != null && !patient.getAllergies().isBlank()) {
            entries.add(Map.of(
                    "resource", Map.of(
                            "resourceType", "AllergyIntolerance",
                            "id", "allergy-" + patient.getId(),
                            "code", Map.of("text", patient.getAllergies()),
                            "patient", Map.of("reference", "Patient/" + patient.getId())
                    )
            ));
        }

        if (patient.getConditions() != null && !patient.getConditions().isBlank()) {
            entries.add(Map.of(
                    "resource", Map.of(
                            "resourceType", "Condition",
                            "id", "condition-" + patient.getId(),
                            "code", Map.of("text", patient.getConditions()),
                            "subject", Map.of("reference", "Patient/" + patient.getId())
                    )
            ));
        }

        for (Prescription rx : prescriptionRepository.findByPatientIdOrderByCreatedAtDesc(patient.getId())) {
            for (var item : rx.getItems()) {
                entries.add(Map.of(
                        "resource", Map.of(
                                "resourceType", "MedicationRequest",
                                "id", item.getId().toString(),
                                "status", rx.getStatus().name().toLowerCase(),
                                "intent", "order",
                                "medicationCodeableConcept", Map.of("text", item.getDrugName() + " " + item.getDose()),
                                "subject", Map.of("reference", "Patient/" + patient.getId()),
                                "requester", Map.of("display", rx.getDoctor().getName() + " (" + rx.getSystem().name() + ")"),
                                "dosageInstruction", List.of(Map.of("text", item.getFrequency() + " · " + Objects.toString(item.getInstructions(), "")))
                        )
                ));
            }
        }

        auditService.log(actorEmail, actor.getRoleId(), "EXPORT_FHIR_BUNDLE", "Patient:" + patient.getId(), ipAddress);

        Map<String, Object> bundle = new LinkedHashMap<>();
        bundle.put("resourceType", "Bundle");
        bundle.put("id", "careloop-fhir-" + patient.getId());
        bundle.put("type", "collection");
        bundle.put("timestamp", OffsetDateTime.now().toString());
        bundle.put("profileStandard", "ABDM-FHIR-R4-Sample");
        bundle.put("entry", entries);
        return bundle;
    }

    @Transactional
    public Map<String, Object> deleteMyData(String email, String ipAddress) {
        User user = getUser(email);
        Patient patient = getPatient(user);
        UUID pid = patient.getId();

        doseLogRepository.deleteAll(doseLogRepository.findByPatientIdOrderByScheduledAtAsc(pid));
        refillRequestRepository.deleteAll(refillRequestRepository.findByPatientIdOrderByCreatedAtDesc(pid));
        followupRepository.deleteAll(followupRepository.findByPatientIdOrderByDueDateAsc(pid));

        List<DoctorBrief> briefs = doctorBriefRepository.findByPatientId(pid);
        doctorBriefRepository.deleteAll(briefs);

        prescriptionRepository.deleteAll(prescriptionRepository.findByPatientIdOrderByCreatedAtDesc(pid));
        documentRepository.deleteAll(documentRepository.findByPatientIdOrderByCreatedAtDesc(pid));
        intakeFormRepository.deleteAll(intakeFormRepository.findByPatientIdOrderByCreatedAtDesc(pid));
        queueTokenRepository.deleteAll(queueTokenRepository.findByPatientId(pid));
        waitlistEntryRepository.deleteAll(waitlistEntryRepository.findByPatientIdOrderByCreatedAtDesc(pid));
        appointmentRepository.deleteAll(appointmentRepository.findByPatientIdOrderByAppointmentDateDescSlotAsc(pid));
        taskRepository.deleteAll(taskRepository.findByPatientIdOrderByCreatedAtDesc(pid));
        notificationRepository.deleteAll(notificationRepository.findByUserIdOrderByCreatedAtDesc(user.getId()));
        familyHelperRepository.findByPatientId(pid).ifPresent(familyHelperRepository::delete);

        consentRepository.findByPatient(patient).ifPresent(c -> {
            c.setReminders(false);
            c.setRecording(false);
            c.setCareTeam(false);
            c.setPharmacy(false);
            c.setFamily(false);
            consentRepository.save(c);
        });

        patient.setName("Deleted Patient");
        patient.setAge(0);
        patient.setPhone("REDACTED");
        patient.setAllergies("");
        patient.setConditions("");
        patient.setRoutine("");
        patient.setAbhaId(null);
        patient.setHelperName(null);
        patientRepository.save(patient);

        // Minimal immutable audit event retained per DPDP / privacy rules
        auditService.log(email, user.getRoleId(), "DELETE_PATIENT_DATA", "Patient:" + pid, ipAddress);

        return Map.of(
                "status", "deleted",
                "patientId", pid.toString(),
                "auditRetained", true
        );
    }

    private User getUser(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private Patient getPatient(User user) {
        return patientRepository.findByUser(user)
                .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));
    }

    private PatientProfileDto mapToDto(Patient patient) {
        return PatientProfileDto.builder()
                .id(patient.getId().toString())
                .name(patient.getName())
                .age(patient.getAge())
                .phone(patient.getPhone())
                .allergies(patient.getAllergies())
                .conditions(patient.getConditions())
                .routine(patient.getRoutine())
                .abhaId(patient.getAbhaId())
                .helperName(patient.getHelperName())
                .build();
    }
}
