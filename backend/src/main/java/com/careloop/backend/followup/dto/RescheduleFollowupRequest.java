package com.careloop.backend.followup.dto;

import jakarta.validation.constraints.FutureOrPresent;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.time.LocalDate;

@Data
public class RescheduleFollowupRequest {
    @NotNull(message = "New due date is required")
    @FutureOrPresent(message = "Follow-up date cannot be in the past")
    private LocalDate dueDate;

    private String followupType;
}
