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
public class DocumentDto {
    private UUID id;
    private UUID patientId;
    private UUID intakeFormId;
    private String originalFilename;
    private String contentType;
    private long fileSizeBytes;
    private OffsetDateTime createdAt;
}
