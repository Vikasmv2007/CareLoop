package com.careloop.backend.admin.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReminderSimulationResponse {
    private UUID patientId;
    private String channel;
    private boolean delivered;
    private String reason;
    private String policyRule;
}
