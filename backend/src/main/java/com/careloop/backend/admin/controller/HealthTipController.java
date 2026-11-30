package com.careloop.backend.admin.controller;

import com.careloop.backend.admin.dto.HealthTipDto;
import com.careloop.backend.admin.service.AdminOperationsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/health-tips")
@RequiredArgsConstructor
@Tag(name = "Health Tips", description = "Hospital-approved diet and lifestyle templates")
public class HealthTipController {

    private final AdminOperationsService adminOperationsService;

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "List hospital-approved diet and lifestyle templates")
    public ResponseEntity<List<HealthTipDto>> listHealthTips(
            @RequestParam(required = false) String condition) {
        return ResponseEntity.ok(adminOperationsService.listHealthTips(condition));
    }
}
