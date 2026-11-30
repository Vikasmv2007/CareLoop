package com.careloop.backend.admin.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LiveEventsSummaryDto {
    private OffsetDateTime serverTimestamp;
    private long appointmentsCount;
    private long openTasksCount;
    private long refillRequestsCount;
    private long overdueFollowupsCount;
    private long pendingAiApprovalsCount;
    private long auditEventsCount;
}
