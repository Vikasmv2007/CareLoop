package com.careloop.backend.intake.dto;

import com.careloop.backend.intake.model.BriefDecision;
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
public class DoctorBriefLineDto {
    private UUID id;
    private int lineOrder;
    private String category;
    private String content;
    private String editedContent;
    private String source;
    private BriefDecision decision;
    private String reviewedBy;
    private OffsetDateTime decidedAt;
}
