package com.careloop.backend.assistant.controller;

import com.careloop.backend.assistant.dto.*;
import com.careloop.backend.assistant.service.AssistantService;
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

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@Tag(name = "Grounded Assistant & Walk-in", description = "Grounded hospital RAG Q&A, multilingual chat, emergency warnings, prompt-injection guard, and walk-in triage")
public class AssistantController {

    private final AssistantService assistantService;

    @PostMapping("/assistant/ask")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Ask grounded hospital Q&A assistant (EN, Hinglish, Kannada) with source citations and safety guard")
    public ResponseEntity<AssistantResponse> ask(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody AskAssistantRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(assistantService.ask(
                userDetails.getUsername(), request, httpRequest.getRemoteAddr()));
    }

    @PostMapping("/walkin/symptom-chat")
    @PreAuthorize("hasAnyRole('WALK_IN', 'PATIENT')")
    @Operation(summary = "Walk-in symptom check: screens emergencies and suggests department without diagnosing")
    public ResponseEntity<SymptomTriageResponse> symptomChat(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody SymptomTriageRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(assistantService.walkInSymptomTriage(
                userDetails.getUsername(), request, httpRequest.getRemoteAddr()));
    }

    @GetMapping("/walkin/nearby-hospitals")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "List nearby hospitals and clinics for walk-in users")
    public ResponseEntity<List<NearbyHospitalDto>> nearbyHospitals() {
        return ResponseEntity.ok(assistantService.listNearbyHospitals());
    }
}
