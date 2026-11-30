package com.careloop.backend.admin.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.util.UUID;

@Data
public class ReminderSimulationRequest {
    @NotNull(message = "Patient ID is required")
    private UUID patientId;

    @NotBlank(message = "Channel is required (CARE or MARKETING)")
    private String channel;

    @NotBlank(message = "Message body is required")
    private String message;

    private boolean marketingOptIn;
}
