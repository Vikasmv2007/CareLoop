package com.careloop.backend.intake.dto;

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
public class IntakeFormDto {
    private UUID id;
    private UUID patientId;
    private UUID appointmentId;
    private String complaint;
    private String duration;
    private String severity;
    private String allergies;
    private String medicines;
    private String history;
    private String recentChanges;
    private String sleepPattern;
    private String appetite;
    private String concerns;
    private OffsetDateTime createdAt;
}
