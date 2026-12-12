package com.careloop.backend.research.controller;

import com.careloop.backend.research.dto.WebResearchDtos.ApprovedSourceDto;
import com.careloop.backend.research.dto.WebResearchDtos.ResearchQueryRequest;
import com.careloop.backend.research.dto.WebResearchDtos.WebResearchResponseDto;
import com.careloop.backend.research.service.WebResearchAgentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/research")
@RequiredArgsConstructor
@Tag(name = "Trusted Web Research Agent", description = "Allowlisted public health web-crawling and cited research synthesis")
public class WebResearchController {

    private final WebResearchAgentService researchAgentService;

    @GetMapping("/sources")
    @PreAuthorize("hasAnyRole('DOCTOR', 'ADMIN', 'PHARMACIST', 'PATIENT')")
    @Operation(summary = "List approved public health research domains and seed sources")
    public ResponseEntity<List<ApprovedSourceDto>> getApprovedSources() {
        return ResponseEntity.ok(researchAgentService.listApprovedSources());
    }

    @PostMapping("/query")
    @PreAuthorize("hasAnyRole('DOCTOR', 'ADMIN', 'PHARMACIST', 'PATIENT')")
    @Operation(summary = "Run controlled web research across approved public health domains")
    public ResponseEntity<WebResearchResponseDto> runResearchQuery(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestBody ResearchQueryRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(researchAgentService.runResearch(
                userDetails.getUsername(), request, httpRequest.getRemoteAddr()));
    }

    @GetMapping("/history")
    @PreAuthorize("hasAnyRole('DOCTOR', 'ADMIN', 'PHARMACIST', 'PATIENT')")
    @Operation(summary = "List authenticated user's research history")
    public ResponseEntity<List<WebResearchResponseDto>> getResearchHistory(
            @AuthenticationPrincipal UserDetails userDetails) {
        return ResponseEntity.ok(researchAgentService.getMyHistory(userDetails.getUsername()));
    }
}
