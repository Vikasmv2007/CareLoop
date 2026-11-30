package com.careloop.backend.appointment.controller;

import com.careloop.backend.appointment.dto.CheckInRequest;
import com.careloop.backend.appointment.dto.CheckInResponse;
import com.careloop.backend.appointment.service.AppointmentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/checkin")
@RequiredArgsConstructor
@Tag(name = "Check-In", description = "Patient and reception queue check-in")
public class CheckInController {

    private final AppointmentService appointmentService;

    @PostMapping
    @PreAuthorize("hasAnyRole('PATIENT', 'ADMIN', 'WALK_IN')")
    @Operation(summary = "Check in for an appointment and receive queue token, position, and estimated wait")
    public ResponseEntity<CheckInResponse> checkIn(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody CheckInRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(appointmentService.checkIn(
                userDetails.getUsername(), request, httpRequest.getRemoteAddr()));
    }
}
