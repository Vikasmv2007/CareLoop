package com.careloop.backend.refill.controller;

import com.careloop.backend.refill.dto.*;
import com.careloop.backend.refill.service.RefillService;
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
@RequestMapping("/api/v1/refills")
@RequiredArgsConstructor
@Tag(name = "Refills", description = "Medication refill request, partner pharmacies, stock toggle, pharmacist review, doctor re-auth/edit, and dispensing")
public class RefillController {

    private final RefillService refillService;

    @PostMapping
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "Request a refill for an active prescription item with refill_allowed=true")
    public ResponseEntity<RefillRequestDto> requestRefill(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody CreateRefillRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(refillService.requestRefill(
                userDetails.getUsername(), request, httpRequest.getRemoteAddr()));
    }

    @GetMapping("/my")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN')")
    @Operation(summary = "List my refill requests")
    public ResponseEntity<List<RefillRequestDto>> getMyRefills(@AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(refillService.getMyRefills(userDetails.getUsername()));
    }

    @GetMapping("/partners")
    @PreAuthorize("hasAnyRole('PATIENT', 'WALK_IN', 'PHARMACIST', 'ADMIN')")
    @Operation(summary = "Nearby licensed partner pharmacy directory (mock data, patient has free choice)")
    public ResponseEntity<List<PartnerPharmacyDto>> getPartnerPharmacies() {
        return ResponseEntity.ok(refillService.getPartnerPharmacies());
    }

    @GetMapping
    @PreAuthorize("hasRole('PHARMACIST')")
    @Operation(summary = "Pharmacist queue showing prescription validity, remaining quantity, and interaction warnings")
    public ResponseEntity<List<RefillRequestDto>> getPharmacistQueue() {
        return ResponseEntity.ok(refillService.getPharmacistQueue());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('PHARMACIST', 'DOCTOR', 'ADMIN')")
    @Operation(summary = "Get refill request details for staff")
    public ResponseEntity<RefillRequestDto> getRefillForStaff(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id) {
        return ResponseEntity.ok(refillService.getRefillForStaff(userDetails.getUsername(), id));
    }

    @PostMapping("/{id}/review")
    @PreAuthorize("hasRole('PHARMACIST')")
    @Operation(summary = "Pharmacist APPROVE, ASK_DOCTOR, or REJECT with reason")
    public ResponseEntity<RefillRequestDto> pharmacistReview(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @Valid @RequestBody PharmacistReviewRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(refillService.pharmacistReview(
                userDetails.getUsername(), id, request, httpRequest.getRemoteAddr()));
    }

    @PostMapping("/{id}/doctor-reauthorize")
    @PreAuthorize("hasRole('DOCTOR')")
    @Operation(summary = "Assigned doctor approves (optionally editing dose) or rejects a refill")
    public ResponseEntity<RefillRequestDto> doctorReauthorize(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @Valid @RequestBody DoctorReauthRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(refillService.doctorReauthorize(
                userDetails.getUsername(), id, request, httpRequest.getRemoteAddr()));
    }

    @PatchMapping("/{id}/stock")
    @PreAuthorize("hasRole('PHARMACIST')")
    @Operation(summary = "Pharmacist toggles in-stock availability flag for a refill item")
    public ResponseEntity<RefillRequestDto> updateStock(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @Valid @RequestBody StockToggleRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(refillService.updateStockAvailability(
                userDetails.getUsername(), id, request, httpRequest.getRemoteAddr()));
    }

    @PatchMapping("/{id}/dispense")
    @PreAuthorize("hasRole('PHARMACIST')")
    @Operation(summary = "Update dispensing status to READY, PICKED_UP, or DELIVERY")
    public ResponseEntity<RefillRequestDto> updateDispensing(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            @Valid @RequestBody UpdateDispensingRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(refillService.updateDispensing(
                userDetails.getUsername(), id, request, httpRequest.getRemoteAddr()));
    }
}
