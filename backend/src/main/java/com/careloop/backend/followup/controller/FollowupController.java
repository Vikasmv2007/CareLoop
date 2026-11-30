package com.careloop.backend.followup.controller;

import com.careloop.backend.followup.dto.*;
import com.careloop.backend.followup.service.FollowupService;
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
@RequestMapping("/api/v1/followups")
@RequiredArgsConstructor
@Tag(name = "Follow-ups", description = "Follow-up scheduling, overdue monitoring, missed-visit reasons, and post-visit check-ins")
public class FollowupController {

    private final FollowupService followupService;

    @GetMapping("/my")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "List follow-ups for the authenticated patient")
    public ResponseEntity<List<FollowupDto>> getMyFollowups(@AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(followupService.getMyFollowups(userDetails.getUsername()));
    }

    @GetMapping("/overdue")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Reception overdue follow-ups list (ADMIN only)")
    public ResponseEntity<List<FollowupDto>> getOverdueFollowups() {
        return ResponseEntity.ok(followupService.getOverdueFollowups());
    }

    @PostMapping("/{id}/missed-reason")
    @PreAuthorize("hasAnyRole('PATIENT', 'ADMIN', 'WALK_IN')")
    @Operation(summary = "Record a missed visit reason and create the corresponding care task")
    public ResponseEntity<FollowupDto> submitMissedReason(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @Valid @RequestBody MissedReasonRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(followupService.submitMissedReason(
                userDetails.getUsername(), id, request, httpRequest.getRemoteAddr()));
    }

    @PostMapping("/{id}/checkin")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Answer the week-after-visit check-in (UNWELL creates a nurse or doctor task)")
    public ResponseEntity<FollowupDto> submitWeekAfterCheckin(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @Valid @RequestBody CheckInAnswerRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(followupService.submitWeekAfterCheckin(
                userDetails.getUsername(), id, request, httpRequest.getRemoteAddr()));
    }

    @PostMapping("/{id}/mark-called")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Mark an overdue follow-up as called by reception/coordinator")
    public ResponseEntity<FollowupDto> markCalled(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(followupService.markCalled(
                userDetails.getUsername(), id, httpRequest.getRemoteAddr()));
    }

    @PostMapping("/{id}/reschedule")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Reschedule an overdue follow-up from the reception call list")
    public ResponseEntity<FollowupDto> rescheduleFollowup(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @Valid @RequestBody RescheduleFollowupRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(followupService.rescheduleFollowup(
                userDetails.getUsername(), id, request, httpRequest.getRemoteAddr()));
    }

    @PostMapping("/{id}/voice-checkin")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN', 'ADMIN')")
    @Operation(summary = "Kannada or Hinglish automated voice check-in with AI disclosure and human option")
    public ResponseEntity<VoiceCheckinResponse> voiceCheckin(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @Valid @RequestBody VoiceCheckinRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(followupService.voiceCheckin(
                userDetails.getUsername(), id, request, httpRequest.getRemoteAddr()));
    }
}
