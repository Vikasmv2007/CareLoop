package com.careloop.backend.intake.controller;

import com.careloop.backend.intake.dto.DocumentDto;
import com.careloop.backend.intake.dto.IntakeFormDto;
import com.careloop.backend.intake.dto.SubmitIntakeRequest;
import com.careloop.backend.intake.service.IntakeService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/intake")
@RequiredArgsConstructor
@Tag(name = "Pre-Visit Intake", description = "Patient intake submission and report upload endpoints")
public class IntakeController {

    private final IntakeService intakeService;

    @PostMapping
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Submit pre-visit intake form")
    public ResponseEntity<IntakeFormDto> submitIntake(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody SubmitIntakeRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(intakeService.submitIntake(
                userDetails.getUsername(), request, httpRequest.getRemoteAddr()));
    }

    @GetMapping("/my")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "List my submitted intake forms")
    public ResponseEntity<List<IntakeFormDto>> getMyIntakes(@AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(intakeService.getMyIntakes(userDetails.getUsername()));
    }

    @PostMapping(value = "/reports", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Upload an old report (PDF or JPG, max 5 MB)")
    public ResponseEntity<DocumentDto> uploadReport(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "intakeFormId", required = false) UUID intakeFormId,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(intakeService.uploadReport(
                userDetails.getUsername(), file, intakeFormId, httpRequest.getRemoteAddr()));
    }

    @GetMapping("/reports/my")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "List my uploaded reports")
    public ResponseEntity<List<DocumentDto>> getMyReports(@AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(intakeService.getMyReports(userDetails.getUsername()));
    }
}
