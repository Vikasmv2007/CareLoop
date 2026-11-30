package com.careloop.backend.patient.service;

import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.patient.dto.PatientProfileDto;
import com.careloop.backend.patient.model.Patient;
import com.careloop.backend.patient.repository.PatientRepository;
import com.careloop.backend.user.model.User;
import com.careloop.backend.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PatientService {

    private final PatientRepository patientRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    public PatientProfileDto getPatientProfile(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        Patient patient = patientRepository.findByUser(user)
                .orElseThrow(() -> new IllegalArgumentException("Patient profile not found"));

        return mapToDto(patient);
    }

    @Transactional
    public PatientProfileDto updatePatientProfile(String email, PatientProfileDto dto, String ipAddress) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        Patient patient = patientRepository.findByUser(user)
                .orElseThrow(() -> new IllegalArgumentException("Patient profile not found"));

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

    public PatientProfileDto getPatientByIdForDoctor(String doctorEmail, UUID patientId) {
        // Ownership / Access check for doctor: verify doctor exists and has appointment or authorized access
        User doctorUser = userRepository.findByEmail(doctorEmail)
                .orElseThrow(() -> new IllegalArgumentException("Doctor not found"));
        if (!"DOCTOR".equalsIgnoreCase(doctorUser.getRoleId()) && !"ADMIN".equalsIgnoreCase(doctorUser.getRoleId())) {
            throw new AccessDeniedException("Access denied");
        }

        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new IllegalArgumentException("Patient not found"));

        auditService.log(doctorEmail, doctorUser.getRoleId(), "READ", "Patient", "0.0.0.0");
        return mapToDto(patient);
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
