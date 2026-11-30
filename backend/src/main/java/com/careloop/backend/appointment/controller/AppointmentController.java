package com.careloop.backend.appointment.controller;

import com.careloop.backend.appointment.dto.*;
import com.careloop.backend.appointment.service.AppointmentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/appointments")
@RequiredArgsConstructor
@Tag(name = "Appointments", description = "Appointment booking, rescheduling, cancellation, waitlist, overbooking, and reception calendar/queue")
public class AppointmentController {

    private final AppointmentService appointmentService;

    @PostMapping
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Book an appointment (prevents double booking and calculates missed-visit risk)")
    public ResponseEntity<AppointmentDto> book(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody BookAppointmentRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(appointmentService.bookAppointment(
                userDetails.getUsername(), request, httpRequest.getRemoteAddr()));
    }

    @GetMapping("/my")
    @PreAuthorize("hasAnyRole('PATIENT', 'DOCTOR', 'WALK_IN')")
    @Operation(summary = "List appointments for the authenticated patient or doctor")
    public ResponseEntity<List<AppointmentDto>> myAppointments(@AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(appointmentService.getMyAppointments(userDetails.getUsername()));
    }

    @PutMapping("/{id}/reschedule")
    @PreAuthorize("hasAnyRole('PATIENT', 'ADMIN', 'WALK_IN')")
    @Operation(summary = "Reschedule an appointment")
    public ResponseEntity<AppointmentDto> reschedule(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @Valid @RequestBody RescheduleAppointmentRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(appointmentService.rescheduleAppointment(
                userDetails.getUsername(), id, request, httpRequest.getRemoteAddr()));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('PATIENT', 'ADMIN', 'WALK_IN')")
    @Operation(summary = "Cancel an appointment and offer slot to next waitlisted patient")
    public ResponseEntity<AppointmentDto> cancel(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @RequestBody(required = false) CancelAppointmentRequest request,
            HttpServletRequest httpRequest) {
        String reason = request != null ? request.getReason() : null;
        return ResponseEntity.ok(appointmentService.cancelAppointment(
                userDetails.getUsername(), id, reason, httpRequest.getRemoteAddr()));
    }

    @PostMapping("/waitlist")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Join waitlist for a doctor on a date")
    public ResponseEntity<WaitlistEntryDto> joinWaitlist(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody WaitlistRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(appointmentService.joinWaitlist(
                userDetails.getUsername(), request, httpRequest.getRemoteAddr()));
    }

    @PostMapping("/waitlist/{waitlistId}/accept")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Accept an offered waitlist slot")
    public ResponseEntity<AppointmentDto> acceptWaitlistOffer(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID waitlistId,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(appointmentService.acceptWaitlistOffer(
                userDetails.getUsername(), waitlistId, httpRequest.getRemoteAddr()));
    }

    @GetMapping("/calendar")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Reception calendar view for a date")
    public ResponseEntity<List<AppointmentDto>> getCalendar(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(appointmentService.getCalendar(date));
    }

    @GetMapping("/overbooking-suggestions")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Overbooking suggestions: 1 extra slot per 6 at-risk appointments per doctor per day")
    public ResponseEntity<List<OverbookingSuggestionDto>> getOverbookingSuggestions(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(appointmentService.getOverbookingSuggestions(date));
    }

    @GetMapping("/queue")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Reception active queue for a date")
    public ResponseEntity<List<CheckInResponse>> getQueue(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return ResponseEntity.ok(appointmentService.getQueue(date));
    }

    @PostMapping("/{id}/token")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Reception issues a queue token for an appointment")
    public ResponseEntity<CheckInResponse> issueToken(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(appointmentService.issueTokenByReception(
                userDetails.getUsername(), id, httpRequest.getRemoteAddr()));
    }
}
