package com.careloop.backend.prescription.controller;

import com.careloop.backend.prescription.dto.PrescriptionDocumentDto;
import com.careloop.backend.prescription.dto.PrescriptionDocumentDto.ExplainRequest;
import com.careloop.backend.prescription.dto.PrescriptionDocumentDto.TtsAudioResponse;
import com.careloop.backend.prescription.service.PrescriptionExplainerService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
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
@RequestMapping("/api/v1/prescriptions/documents")
@RequiredArgsConstructor
@Tag(name = "Prescription Document Explainer", description = "Private prescription document upload, extraction, trilingual explanation, and voice TTS")
public class PrescriptionDocumentController {

    private final PrescriptionExplainerService explainerService;

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Upload prescription PDF/JPG/PNG (<=5MB), extract fields, and generate EN/KN/HI plain-language summary")
    public ResponseEntity<PrescriptionDocumentDto> uploadPrescriptionDocument(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "aiProcessingConsent", defaultValue = "false") boolean aiProcessingConsent,
            @RequestParam(value = "language", defaultValue = "EN") String language,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(explainerService.uploadAndProcess(
                userDetails.getUsername(), file, aiProcessingConsent, language, httpRequest.getRemoteAddr()));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "List authenticated patient's uploaded prescription documents")
    public ResponseEntity<List<PrescriptionDocumentDto>> listMyPrescriptionDocuments(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestParam(value = "language", defaultValue = "EN") String language) {
        return ResponseEntity.ok(explainerService.listMyDocuments(userDetails.getUsername(), language));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Get a patient's own extracted prescription document")
    public ResponseEntity<PrescriptionDocumentDto> getMyPrescriptionDocument(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @RequestParam(value = "language", defaultValue = "EN") String language,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(explainerService.getMyDocument(
                userDetails.getUsername(), id, language, httpRequest.getRemoteAddr()));
    }

    @PostMapping("/{id}/explain")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Generate or retrieve consent-gated plain-language explanation in EN, KN, or HI")
    public ResponseEntity<PrescriptionDocumentDto> explainDocument(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @RequestBody(required = false) ExplainRequest request,
            HttpServletRequest httpRequest) {
        String lang = request != null ? request.getLanguage() : "EN";
        boolean consent = request != null && request.isAiProcessingConsent();
        return ResponseEntity.ok(explainerService.explainDocument(
                userDetails.getUsername(), id, lang, consent, httpRequest.getRemoteAddr()));
    }

    @PostMapping("/{id}/tts")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Generate server-side TTS audio when configured or return graceful fallback instruction")
    public ResponseEntity<TtsAudioResponse> synthesizeSpeech(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @RequestParam(value = "language", defaultValue = "EN") String language,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(explainerService.synthesizeSpeech(
                userDetails.getUsername(), id, language, httpRequest.getRemoteAddr()));
    }
}
