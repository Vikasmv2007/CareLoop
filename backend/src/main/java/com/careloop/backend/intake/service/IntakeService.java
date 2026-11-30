package com.careloop.backend.intake.service;

import com.careloop.backend.appointment.model.Appointment;
import com.careloop.backend.appointment.repository.AppointmentRepository;
import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.intake.dto.DocumentDto;
import com.careloop.backend.intake.dto.IntakeFormDto;
import com.careloop.backend.intake.dto.SubmitIntakeRequest;
import com.careloop.backend.intake.model.Document;
import com.careloop.backend.intake.model.IntakeForm;
import com.careloop.backend.intake.repository.DocumentRepository;
import com.careloop.backend.intake.repository.IntakeFormRepository;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class IntakeService {

    private final IntakeFormRepository intakeFormRepository;
    private final DocumentRepository documentRepository;
    private final AppointmentRepository appointmentRepository;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;
    private final DocumentStorageService storageService;
    private final AuditService auditService;

    @Transactional
    public IntakeFormDto submitIntake(String email, SubmitIntakeRequest request, String ipAddress) {
        User user = getUser(email);
        Patient patient = getPatientForUser(user);

        Appointment appointment = null;
        if (request.getAppointmentId() != null) {
            appointment = appointmentRepository.findById(request.getAppointmentId())
                    .orElseThrow(() -> new ResourceNotFoundException("Appointment not found"));
            if (!appointment.getPatient().getId().equals(patient.getId())) {
                throw new AccessDeniedException("You cannot submit intake for another patient's appointment.");
            }
        }

        IntakeForm form = IntakeForm.builder()
                .patient(patient)
                .appointment(appointment)
                .chiefComplaint(request.getComplaint())
                .duration(request.getDuration())
                .severity(request.getSeverity())
                .allergies(request.getAllergies())
                .currentMedicines(request.getMedicines())
                .medicalHistory(request.getHistory())
                .recentChanges(request.getRecentChanges())
                .sleepPattern(request.getSleepPattern())
                .appetite(request.getAppetite())
                .concerns(request.getConcerns())
                .build();
        intakeFormRepository.save(form);
        auditService.log(email, user.getRoleId(), "SUBMIT_INTAKE", "IntakeForm:" + form.getId(), ipAddress);

        return mapIntakeDto(form);
    }

    @Transactional
    public DocumentDto uploadReport(String email, MultipartFile file, UUID intakeFormId, String ipAddress) {
        User user = getUser(email);
        Patient patient = getPatientForUser(user);

        IntakeForm intakeForm = null;
        if (intakeFormId != null) {
            intakeForm = intakeFormRepository.findById(intakeFormId)
                    .orElseThrow(() -> new ResourceNotFoundException("Intake form not found"));
            if (!intakeForm.getPatient().getId().equals(patient.getId())) {
                throw new AccessDeniedException("You cannot attach a report to another patient's intake form.");
            }
        }

        DocumentStorageService.StoredFile stored = storageService.storeReport(file);
        String safeOriginalName = file.getOriginalFilename() != null
                ? file.getOriginalFilename().replaceAll("[^a-zA-Z0-9._-]", "_")
                : "report";

        Document doc = Document.builder()
                .patient(patient)
                .intakeForm(intakeForm)
                .originalFilename(safeOriginalName)
                .storedFilename(stored.storedFilename())
                .storagePath(stored.storagePath())
                .contentType(stored.normalizedContentType())
                .fileSizeBytes(stored.size())
                .build();
        documentRepository.save(doc);

        auditService.log(email, user.getRoleId(), "UPLOAD_REPORT", "Document:" + doc.getId(), ipAddress);
        return mapDocumentDto(doc);
    }

    public List<IntakeFormDto> getMyIntakes(String email) {
        Patient patient = getPatientForUser(getUser(email));
        return intakeFormRepository.findByPatientIdOrderByCreatedAtDesc(patient.getId()).stream()
                .map(this::mapIntakeDto)
                .toList();
    }

    public List<DocumentDto> getMyReports(String email) {
        Patient patient = getPatientForUser(getUser(email));
        return documentRepository.findByPatientIdOrderByCreatedAtDesc(patient.getId()).stream()
                .map(this::mapDocumentDto)
                .toList();
    }

    public IntakeFormDto mapIntakeDto(IntakeForm form) {
        return IntakeFormDto.builder()
                .id(form.getId())
                .patientId(form.getPatient().getId())
                .appointmentId(form.getAppointment() != null ? form.getAppointment().getId() : null)
                .complaint(form.getChiefComplaint())
                .duration(form.getDuration())
                .severity(form.getSeverity())
                .allergies(form.getAllergies())
                .medicines(form.getCurrentMedicines())
                .history(form.getMedicalHistory())
                .recentChanges(form.getRecentChanges())
                .sleepPattern(form.getSleepPattern())
                .appetite(form.getAppetite())
                .concerns(form.getConcerns())
                .createdAt(form.getCreatedAt())
                .build();
    }

    private User getUser(String email) {
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private Patient getPatientForUser(User user) {
        return patientRepository.findByUser(user)
                .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));
    }

    private DocumentDto mapDocumentDto(Document doc) {
        return DocumentDto.builder()
                .id(doc.getId())
                .patientId(doc.getPatient().getId())
                .intakeFormId(doc.getIntakeForm() != null ? doc.getIntakeForm().getId() : null)
                .originalFilename(doc.getOriginalFilename())
                .contentType(doc.getContentType())
                .fileSizeBytes(doc.getFileSizeBytes())
                .createdAt(doc.getCreatedAt())
                .build();
    }
}
