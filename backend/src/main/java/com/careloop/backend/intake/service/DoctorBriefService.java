package com.careloop.backend.intake.service;

import com.careloop.backend.appointment.model.Appointment;
import com.careloop.backend.appointment.repository.AppointmentRepository;
import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.BusinessRuleException;
import com.careloop.backend.common.exception.ConsentRequiredException;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.consent.repository.ConsentRepository;
import com.careloop.backend.doctor.model.Doctor;
import com.careloop.backend.doctor.repository.DoctorRepository;
import com.careloop.backend.intake.dto.BriefLineDecisionRequest;
import com.careloop.backend.intake.dto.DoctorBriefDto;
import com.careloop.backend.intake.dto.DoctorBriefLineDto;
import com.careloop.backend.intake.dto.IntakeFormDto;
import com.careloop.backend.intake.model.*;
import com.careloop.backend.intake.repository.DoctorBriefLineRepository;
import com.careloop.backend.intake.repository.DoctorBriefRepository;
import com.careloop.backend.intake.repository.DocumentRepository;
import com.careloop.backend.intake.repository.IntakeFormRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DoctorBriefService {

    private final DoctorBriefRepository briefRepository;
    private final DoctorBriefLineRepository lineRepository;
    private final AppointmentRepository appointmentRepository;
    private final DoctorRepository doctorRepository;
    private final IntakeFormRepository intakeFormRepository;
    private final DocumentRepository documentRepository;
    private final ConsentRepository consentRepository;
    private final BriefGenerator briefGenerator;
    private final IntakeService intakeService;
    private final AuditService auditService;

    @Transactional
    public DoctorBriefDto getOrCreateBriefForAppointment(String doctorEmail, UUID appointmentId, String ipAddress) {
        Doctor doctor = doctorRepository.findByUserEmail(doctorEmail)
                .orElseThrow(() -> new ResourceNotFoundException("Doctor profile not found"));

        Appointment appointment = appointmentRepository.findById(appointmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Appointment not found"));

        if (!appointment.getDoctor().getId().equals(doctor.getId())) {
            throw new AccessDeniedException("You can only view briefs for your own appointments.");
        }

        boolean careTeamConsent = consentRepository.findByPatient(appointment.getPatient())
                .map(Consent::isCareTeam)
                .orElse(true);
        if (!careTeamConsent) {
            throw new ConsentRequiredException("Patient has disabled care-team data sharing consent.");
        }

        IntakeForm intake = intakeFormRepository.findFirstByAppointmentIdOrderByCreatedAtDesc(appointmentId)
                .or(() -> intakeFormRepository.findFirstByPatientIdOrderByCreatedAtDesc(appointment.getPatient().getId()))
                .orElse(null);

        DoctorBrief brief = briefRepository.findByAppointmentId(appointmentId).orElseGet(() -> {
            List<Document> reports = documentRepository.findByPatientIdOrderByCreatedAtDesc(appointment.getPatient().getId());

            DoctorBrief created = DoctorBrief.builder()
                    .appointment(appointment)
                    .patient(appointment.getPatient())
                    .doctor(doctor)
                    .generatorType(briefGenerator.generatorType())
                    .build();

            List<BriefGenerator.GeneratedLine> generated = briefGenerator.generate(
                    appointment.getPatient(), appointment, intake, reports);

            int order = 1;
            for (BriefGenerator.GeneratedLine gl : generated) {
                if (gl.source() == null || gl.source().isBlank()) {
                    throw new BusinessRuleException("Brief faithfulness error: every generated brief line must include a source.");
                }
                created.getLines().add(DoctorBriefLine.builder()
                        .brief(created)
                        .lineOrder(order++)
                        .category(gl.category())
                        .content(gl.content())
                        .source(gl.source())
                        .decision(BriefDecision.PENDING)
                        .build());
            }

            DoctorBrief saved = briefRepository.save(created);
            auditService.log(doctorEmail, "DOCTOR", "GENERATE_BRIEF", "DoctorBrief:" + saved.getId(), ipAddress);
            return saved;
        });

        return mapToDto(brief, intake);
    }

    @Transactional
    public DoctorBriefLineDto decideLine(
            String doctorEmail, UUID lineId, BriefLineDecisionRequest request, String ipAddress) {
        Doctor doctor = doctorRepository.findByUserEmail(doctorEmail)
                .orElseThrow(() -> new ResourceNotFoundException("Doctor profile not found"));

        DoctorBriefLine line = lineRepository.findById(lineId)
                .orElseThrow(() -> new ResourceNotFoundException("Brief line not found"));

        if (!line.getBrief().getDoctor().getId().equals(doctor.getId())) {
            throw new AccessDeniedException("You can only review brief lines for your own patients.");
        }

        if (request.getDecision() == BriefDecision.PENDING) {
            throw new BusinessRuleException("Decision must be ACCEPTED, EDITED, or REJECTED.");
        }

        if (request.getDecision() == BriefDecision.EDITED
                && (request.getEditedContent() == null || request.getEditedContent().isBlank())) {
            throw new BusinessRuleException("Edited content is required when decision is EDITED.");
        }

        line.setDecision(request.getDecision());
        if (request.getDecision() == BriefDecision.EDITED) {
            line.setEditedContent(request.getEditedContent());
        }
        line.setReviewedBy(doctor.getName());
        line.setDecidedAt(OffsetDateTime.now());
        lineRepository.save(line);

        auditService.log(doctorEmail, "DOCTOR", "BRIEF_LINE_" + request.getDecision().name(),
                "DoctorBriefLine:" + line.getId(), ipAddress);

        return mapLineDto(line);
    }

    private DoctorBriefDto mapToDto(DoctorBrief brief, IntakeForm intake) {
        boolean allAttributed = brief.getLines().stream()
                .allMatch(l -> l.getSource() != null && !l.getSource().isBlank());
        IntakeFormDto rawIntakeDto = intake != null ? intakeService.mapIntakeDto(intake) : null;

        return DoctorBriefDto.builder()
                .id(brief.getId())
                .appointmentId(brief.getAppointment().getId())
                .patientId(brief.getPatient().getId())
                .patientName(brief.getPatient().getName())
                .doctorId(brief.getDoctor().getId())
                .generatorType(brief.getGeneratorType())
                .faithful(allAttributed)
                .rawIntake(rawIntakeDto)
                .lines(brief.getLines().stream().map(this::mapLineDto).toList())
                .createdAt(brief.getCreatedAt())
                .build();
    }

    private DoctorBriefLineDto mapLineDto(DoctorBriefLine line) {
        return DoctorBriefLineDto.builder()
                .id(line.getId())
                .lineOrder(line.getLineOrder())
                .category(line.getCategory())
                .content(line.getContent())
                .editedContent(line.getEditedContent())
                .source(line.getSource())
                .decision(line.getDecision())
                .reviewedBy(line.getReviewedBy())
                .decidedAt(line.getDecidedAt())
                .build();
    }
}
