package com.careloop.backend.consent.controller;

import com.careloop.backend.consent.dto.ConsentDto;
import com.careloop.backend.consent.service.ConsentService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/consents")
@RequiredArgsConstructor
public class ConsentController {

    private final ConsentService consentService;

    @GetMapping
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<ConsentDto> getConsent(@AuthenticationPrincipal UserDetails userDetails) {
        ConsentDto consent = consentService.getConsent(userDetails.getUsername());
        return ResponseEntity.ok(consent);
    }

    @PutMapping
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<ConsentDto> updateConsent(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody ConsentDto dto,
            HttpServletRequest request) {
        String ipAddress = request.getRemoteAddr();
        ConsentDto updated = consentService.updateConsent(userDetails.getUsername(), dto, ipAddress);
        return ResponseEntity.ok(updated);
    }
}
