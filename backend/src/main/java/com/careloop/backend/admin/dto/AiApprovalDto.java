package com.careloop.backend.admin.dto;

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
public class AiApprovalDto {
    private UUID id;
    private String title;
    private String proposedAction;
    private UUID patientId;
    private String patientName;
    private String sourceTemplate;
    private String status;
    private String editedAction;
    private String reviewedBy;
    private OffsetDateTime reviewedAt;
}
