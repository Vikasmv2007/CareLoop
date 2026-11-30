package com.careloop.backend.admin.controller;

import com.careloop.backend.admin.dto.LiveEventsSummaryDto;
import com.careloop.backend.admin.service.AdminOperationsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/events")
@RequiredArgsConstructor
@Tag(name = "Live Workspace Sync", description = "Live cross-role workspace counts and synchronization snapshot")
public class LiveEventsController {

    private final AdminOperationsService adminOperationsService;

    @GetMapping("/summary")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Get live cross-role workspace state counts and server timestamp")
    public ResponseEntity<LiveEventsSummaryDto> getLiveSummary() {
        return ResponseEntity.ok(adminOperationsService.getLiveEventsSummary());
    }
}
