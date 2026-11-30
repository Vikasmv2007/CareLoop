package com.careloop.backend.breach.dto;

import com.careloop.backend.breach.model.BreachStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BreachDto {
    private UUID id;
    private String title;
    private String description;
    private OffsetDateTime detectedAt;
    private OffsetDateTime reportingDeadline;
    private long remainingSeconds;
    private BreachStatus status;
    private OffsetDateTime reportedAt;
    private String reportedBy;
}
