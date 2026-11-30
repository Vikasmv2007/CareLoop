package com.careloop.backend.patient.controller;

import com.careloop.backend.patient.dto.PatientProfileDto;
import com.careloop.backend.patient.service.PatientService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/patients")
@RequiredArgsConstructor
public class PatientController {

    private final PatientService patientService;

    @GetMapping("/me")
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<PatientProfileDto> getMyProfile(@AuthenticationPrincipal UserDetails userDetails) {
        PatientProfileDto profile = patientService.getPatientProfile(userDetails.getUsername());
        return ResponseEntity.ok(profile);
    }

    @PutMapping("/me")
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<PatientProfileDto> updateMyProfile(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody PatientProfileDto dto,
            HttpServletRequest request) {
        String ipAddress = request.getRemoteAddr();
        PatientProfileDto updated = patientService.updatePatientProfile(userDetails.getUsername(), dto, ipAddress);
        return ResponseEntity.ok(updated);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('DOCTOR', 'ADMIN', 'PHARMACIST')")
    public ResponseEntity<PatientProfileDto> getPatientById(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id) {
        PatientProfileDto profile = patientService.getPatientByIdForDoctor(userDetails.getUsername(), id);
        return ResponseEntity.ok(profile);
    }
}
