package com.careloop.backend.prescription.controller;

import com.careloop.backend.prescription.dto.DoseLogDto;
import com.careloop.backend.prescription.dto.LogDoseRequest;
import com.careloop.backend.prescription.service.DoseService;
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
@RequestMapping("/api/v1/doses")
@RequiredArgsConstructor
@Tag(name = "Doses", description = "Dose schedule and adherence logging")
public class DoseController {

    private final DoseService doseService;

    @GetMapping("/my")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "List scheduled and logged doses for the authenticated patient")
    public ResponseEntity<List<DoseLogDto>> getMyDoses(@AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(doseService.getMyDoses(userDetails.getUsername()));
    }

    @PostMapping("/{doseId}/log")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Mark a dose TAKEN or MISSED (triggers staff task & gentle notice after 2 missed doses in a row if reminder consent is on)")
    public ResponseEntity<DoseLogDto> logDose(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID doseId,
            @Valid @RequestBody LogDoseRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(doseService.logDose(
                userDetails.getUsername(), doseId, request, httpRequest.getRemoteAddr()));
    }
}
