package com.careloop.backend.patient.controller;

import com.careloop.backend.patient.dto.FamilyHelperDto;
import com.careloop.backend.patient.dto.PatientDataExportDto;
import com.careloop.backend.patient.dto.PatientProfileDto;
import com.careloop.backend.patient.dto.PatientTimelineDto;
import com.careloop.backend.patient.service.PatientService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/patients")
@RequiredArgsConstructor
@Tag(name = "Patients", description = "Patient profile, family helper, timeline, data export/deletion, and FHIR export")
public class PatientController {

    private final PatientService patientService;

    @GetMapping("/me")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Get authenticated patient's profile")
    public ResponseEntity<PatientProfileDto> getMyProfile(@AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(patientService.getPatientProfile(userDetails.getUsername()));
    }

    @PutMapping("/me")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Update authenticated patient's profile")
    public ResponseEntity<PatientProfileDto> updateMyProfile(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody PatientProfileDto dto,
            HttpServletRequest request) {
        return ResponseEntity.ok(patientService.updatePatientProfile(
                userDetails.getUsername(), dto, request.getRemoteAddr()));
    }

    @GetMapping("/me/family-helper")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Get family helper details and consent state")
    public ResponseEntity<FamilyHelperDto> getMyFamilyHelper(@AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(patientService.getMyFamilyHelper(userDetails.getUsername()));
    }

    @PutMapping("/me/family-helper")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Add or update family helper details")
    public ResponseEntity<FamilyHelperDto> upsertFamilyHelper(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody FamilyHelperDto dto,
            HttpServletRequest request) {
        return ResponseEntity.ok(patientService.upsertFamilyHelper(
                userDetails.getUsername(), dto, request.getRemoteAddr()));
    }

    @GetMapping("/me/export")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Export all patient data in JSON format (DPDP data portability)")
    public ResponseEntity<PatientDataExportDto> exportMyData(
            @AuthenticationPrincipal UserDetails userDetails,
            HttpServletRequest request) {
        return ResponseEntity.ok(patientService.exportMyData(userDetails.getUsername(), request.getRemoteAddr()));
    }

    @GetMapping("/me/fhir-export")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Export sample FHIR R4 Bundle for ABDM readiness")
    public ResponseEntity<Map<String, Object>> exportMyFhir(
            @AuthenticationPrincipal UserDetails userDetails,
            HttpServletRequest request) {
        return ResponseEntity.ok(patientService.exportFhirBundle(
                userDetails.getUsername(), null, request.getRemoteAddr()));
    }

    @DeleteMapping("/me")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Delete patient clinical data and anonymize profile while retaining immutable audit trail")
    public ResponseEntity<Map<String, Object>> deleteMyData(
            @AuthenticationPrincipal UserDetails userDetails,
            HttpServletRequest request) {
        return ResponseEntity.ok(patientService.deleteMyData(userDetails.getUsername(), request.getRemoteAddr()));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('DOCTOR', 'ADMIN', 'PHARMACIST')")
    @Operation(summary = "Get patient profile by ID (enforces doctor appointment ownership and pharmacy consent)")
    public ResponseEntity<PatientProfileDto> getPatientById(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id) {
        return ResponseEntity.ok(patientService.getPatientByIdForDoctor(userDetails.getUsername(), id));
    }

    @GetMapping("/{id}/timeline")
    @PreAuthorize("hasAnyRole('DOCTOR', 'ADMIN')")
    @Operation(summary = "Get consolidated patient timeline (visits, prescriptions, intakes, follow-ups, notes)")
    public ResponseEntity<PatientTimelineDto> getPatientTimeline(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            HttpServletRequest request) {
        return ResponseEntity.ok(patientService.getPatientTimeline(
                userDetails.getUsername(), id, request.getRemoteAddr()));
    }

    @GetMapping("/{id}/fhir-export")
    @PreAuthorize("hasAnyRole('ADMIN', 'PATIENT')")
    @Operation(summary = "Admin/self FHIR R4 Bundle sample export for ABDM readiness")
    public ResponseEntity<Map<String, Object>> exportPatientFhir(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            HttpServletRequest request) {
        return ResponseEntity.ok(patientService.exportFhirBundle(
                userDetails.getUsername(), id, request.getRemoteAddr()));
    }
}
