package com.careloop.backend.intake.controller;

import com.careloop.backend.intake.dto.BriefLineDecisionRequest;
import com.careloop.backend.intake.dto.DoctorBriefDto;
import com.careloop.backend.intake.dto.DoctorBriefLineDto;
import com.careloop.backend.intake.service.DoctorBriefService;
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

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/briefs")
@RequiredArgsConstructor
@Tag(name = "Doctor Briefs", description = "Structured pre-visit doctor brief with source attribution and clinician decisions")
public class DoctorBriefController {

    private final DoctorBriefService doctorBriefService;

    @GetMapping("/appointments/{appointmentId}")
    @PreAuthorize("hasRole('DOCTOR')")
    @Operation(summary = "Get or generate structured doctor brief for an assigned appointment")
    public ResponseEntity<DoctorBriefDto> getBrief(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID appointmentId,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(doctorBriefService.getOrCreateBriefForAppointment(
                userDetails.getUsername(), appointmentId, httpRequest.getRemoteAddr()));
    }

    @PatchMapping("/lines/{lineId}")
    @PreAuthorize("hasRole('DOCTOR')")
    @Operation(summary = "Accept, edit, or reject an individual brief line")
    public ResponseEntity<DoctorBriefLineDto> decideBriefLine(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID lineId,
            @Valid @RequestBody BriefLineDecisionRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(doctorBriefService.decideLine(
                userDetails.getUsername(), lineId, request, httpRequest.getRemoteAddr()));
    }
}
