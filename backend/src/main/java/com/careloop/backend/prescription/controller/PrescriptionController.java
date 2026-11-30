package com.careloop.backend.prescription.controller;

import com.careloop.backend.prescription.dto.CreatePrescriptionRequest;
import com.careloop.backend.prescription.dto.CrossSystemMedicinesDto;
import com.careloop.backend.prescription.dto.PrescriptionDto;
import com.careloop.backend.prescription.dto.PrescriptionExplanationDto;
import com.careloop.backend.prescription.service.PrescriptionService;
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

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/prescriptions")
@RequiredArgsConstructor
@Tag(name = "Prescriptions", description = "System-restricted clinician prescriptions, cross-system view, explainer, and interaction checks")
public class PrescriptionController {

    private final PrescriptionService prescriptionService;

    @PostMapping
    @PreAuthorize("hasRole('DOCTOR')")
    @Operation(summary = "Create a prescription (assigned doctor only, matching medical system, returns interaction warnings)")
    public ResponseEntity<PrescriptionDto> createPrescription(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody CreatePrescriptionRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(prescriptionService.createPrescription(
                userDetails.getUsername(), request, httpRequest.getRemoteAddr()));
    }

    @GetMapping("/my")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "List prescriptions for the authenticated patient")
    public ResponseEntity<List<PrescriptionDto>> getMyPrescriptions(
            @AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(prescriptionService.getMyPrescriptions(userDetails.getUsername()));
    }

    @GetMapping("/my/{id}/explain")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Plain-language explanation grounded strictly in the doctor's structured prescription")
    public ResponseEntity<PrescriptionExplanationDto> explainMyPrescription(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id) {
        return ResponseEntity.ok(prescriptionService.explainMyPrescription(userDetails.getUsername(), id));
    }

    @GetMapping("/patient/{patientId}")
    @PreAuthorize("hasAnyRole('DOCTOR', 'PHARMACIST', 'ADMIN')")
    @Operation(summary = "List prescriptions for a patient (enforces doctor assignment and pharmacy consent)")
    public ResponseEntity<List<PrescriptionDto>> getPatientPrescriptions(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID patientId) {
        return ResponseEntity.ok(prescriptionService.getPatientPrescriptions(userDetails.getUsername(), patientId));
    }

    @GetMapping("/patient/{patientId}/cross-system")
    @PreAuthorize("hasRole('DOCTOR')")
    @Operation(summary = "Consent-gated cross-system active medicines (Allopathy <-> Ayurveda) with interaction flags")
    public ResponseEntity<CrossSystemMedicinesDto> getCrossSystemMedicines(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID patientId,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(prescriptionService.getCrossSystemMedicines(
                userDetails.getUsername(), patientId, httpRequest.getRemoteAddr()));
    }
}
