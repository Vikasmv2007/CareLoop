package com.careloop.backend.followup.dto;

import com.careloop.backend.followup.model.FollowupStatus;
import com.careloop.backend.followup.model.MissedVisitReason;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FollowupDto {
    private UUID id;
    private UUID patientId;
    private String patientName;
    private UUID doctorId;
    private String doctorName;
    private LocalDate dueDate;
    private String followupType;
    private FollowupStatus status;
    private MissedVisitReason missedReason;
    private OffsetDateTime reminder48hSentAt;
    private OffsetDateTime weekAfterCheckinSentAt;
    private String weekAfterCheckinStatus;
    private String suggestedScript;
    private OffsetDateTime calledAt;
    private String calledBy;
}
