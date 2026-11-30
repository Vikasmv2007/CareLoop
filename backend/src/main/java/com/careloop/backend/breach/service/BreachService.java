package com.careloop.backend.breach.service;

import com.careloop.backend.breach.dto.BreachDto;
import com.careloop.backend.breach.dto.CreateBreachRequest;
import com.careloop.backend.breach.model.Breach;
import com.careloop.backend.breach.model.BreachStatus;
import com.careloop.backend.breach.repository.BreachRepository;
import com.careloop.backend.common.audit.AuditService;
import com.careloop.backend.common.exception.BusinessRuleException;
import com.careloop.backend.common.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class BreachService {

    private static final long REPORTING_WINDOW_HOURS = 72L;

    private final BreachRepository breachRepository;
    private final AuditService auditService;

    @Transactional
    public BreachDto recordBreach(String adminEmail, CreateBreachRequest request, String ipAddress) {
        OffsetDateTime detectedAt = OffsetDateTime.now();
        OffsetDateTime deadline = detectedAt.plusHours(REPORTING_WINDOW_HOURS);

        Breach breach = Breach.builder()
                .title(request.getTitle().trim())
                .description(request.getDescription())
                .detectedAt(detectedAt)
                .reportingDeadline(deadline)
                .status(BreachStatus.INVESTIGATING)
                .build();
        breachRepository.save(breach);

        auditService.log(adminEmail, "ADMIN", "RECORD_BREACH_INCIDENT", "Breach:" + breach.getId(), ipAddress);
        return mapToDto(breach);
    }

    public List<BreachDto> listBreaches() {
        return breachRepository.findAllByOrderByDetectedAtDesc().stream()
                .map(this::mapToDto)
                .toList();
    }

    @Transactional
    public BreachDto markReported(String adminEmail, UUID breachId, String ipAddress) {
        Breach breach = breachRepository.findById(breachId)
                .orElseThrow(() -> new ResourceNotFoundException("Breach record not found"));

        if (breach.getStatus() == BreachStatus.REPORTED) {
            throw new BusinessRuleException("Breach has already been marked as reported.");
        }

        breach.setStatus(BreachStatus.REPORTED);
        breach.setReportedAt(OffsetDateTime.now());
        breach.setReportedBy(adminEmail);
        breachRepository.save(breach);

        auditService.log(adminEmail, "ADMIN", "MARK_BREACH_REPORTED", "Breach:" + breachId, ipAddress);
        return mapToDto(breach);
    }

    private BreachDto mapToDto(Breach b) {
        long remaining = Math.max(0L, Duration.between(OffsetDateTime.now(), b.getReportingDeadline()).getSeconds());
        return BreachDto.builder()
                .id(b.getId())
                .title(b.getTitle())
                .description(b.getDescription())
                .detectedAt(b.getDetectedAt())
                .reportingDeadline(b.getReportingDeadline())
                .remainingSeconds(remaining)
                .status(b.getStatus())
                .reportedAt(b.getReportedAt())
                .reportedBy(b.getReportedBy())
                .build();
    }
}
