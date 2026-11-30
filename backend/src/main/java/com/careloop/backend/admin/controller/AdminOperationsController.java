package com.careloop.backend.admin.controller;

import com.careloop.backend.admin.dto.*;
import com.careloop.backend.admin.model.BillingTariff;
import com.careloop.backend.admin.service.AdminOperationsService;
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
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin Operations", description = "KPI dashboard, AI approval queue, MCP permissions matrix, reminder simulator, and billing tariff check")
public class AdminOperationsController {

    private final AdminOperationsService adminOperationsService;

    @GetMapping("/dashboard")
    @Operation(summary = "Get hospital continuity KPIs (missed visits, follow-up completion, refills, reminders, AI override rate)")
    public ResponseEntity<AdminDashboardDto> getDashboard() {
        return ResponseEntity.ok(adminOperationsService.getDashboard());
    }

    @GetMapping("/ai-approvals")
    @Operation(summary = "List human-approval queue items for AI-proposed actions")
    public ResponseEntity<List<AiApprovalDto>> listAiApprovals() {
        return ResponseEntity.ok(adminOperationsService.listAiApprovals());
    }

    @PostMapping("/ai-approvals/{id}/decide")
    @Operation(summary = "Approve, edit, or reject an AI proposal before any care action occurs")
    public ResponseEntity<AiApprovalDto> decideAiApproval(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @Valid @RequestBody DecideAiApprovalRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(adminOperationsService.decideAiApproval(
                userDetails.getUsername(), id, request, httpRequest.getRemoteAddr()));
    }

    @GetMapping("/permissions")
    @Operation(summary = "View read-only MCP tool layer permissions per role")
    public ResponseEntity<List<PermissionMatrixItemDto>> getPermissionsMatrix() {
        return ResponseEntity.ok(adminOperationsService.getPermissionsMatrix());
    }

    @PostMapping("/reminders/simulate")
    @Operation(summary = "Simulate CARE (utility) vs MARKETING reminder channel isolation and consent rules")
    public ResponseEntity<ReminderSimulationResponse> simulateReminder(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody ReminderSimulationRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(adminOperationsService.simulateReminder(
                userDetails.getUsername(), request, httpRequest.getRemoteAddr()));
    }

    @GetMapping("/billing-tariffs")
    @Operation(summary = "List fixed hospital billing tariff rules")
    public ResponseEntity<List<BillingTariff>> listTariffs() {
        return ResponseEntity.ok(adminOperationsService.listTariffs());
    }

    @PostMapping("/billing-check")
    @Operation(summary = "Compare an invoice against fixed hospital tariff rules")
    public ResponseEntity<BillingCheckResponse> checkBilling(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody BillingCheckRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(adminOperationsService.checkBilling(
                userDetails.getUsername(), request, httpRequest.getRemoteAddr()));
    }
}
