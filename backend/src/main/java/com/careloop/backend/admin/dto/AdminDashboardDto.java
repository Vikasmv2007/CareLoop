package com.careloop.backend.admin.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminDashboardDto {
    private long totalAppointments;
    private long missedVisitsCount;
    private long totalFollowups;
    private long completedFollowups;
    private double followupCompletionRatePercent;
    private long refillRequestsCount;
    private long remindersDeliveredCount;
    private long openTasksCount;
    private long pendingAiApprovalsCount;
    private double aiOverrideRatePercent;
}
