package com.careloop.backend.breach.controller;

import com.careloop.backend.breach.dto.BreachDto;
import com.careloop.backend.breach.dto.CreateBreachRequest;
import com.careloop.backend.breach.service.BreachService;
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
@RequestMapping("/api/v1/breaches")
@RequiredArgsConstructor
@Tag(name = "Breach Log", description = "Admin incident tracking with 72-hour regulatory reporting countdown")
public class BreachController {

    private final BreachService breachService;

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Record a security/privacy incident with a 72-hour reporting deadline")
    public ResponseEntity<BreachDto> recordBreach(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody CreateBreachRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(breachService.recordBreach(
                userDetails.getUsername(), request, httpRequest.getRemoteAddr()));
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "List recorded breaches with live remaining reporting seconds")
    public ResponseEntity<List<BreachDto>> listBreaches() {
        return ResponseEntity.ok(breachService.listBreaches());
    }

    @PostMapping("/{id}/report")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Mark a breach incident as reported")
    public ResponseEntity<BreachDto> markReported(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(breachService.markReported(
                userDetails.getUsername(), id, httpRequest.getRemoteAddr()));
    }
}
