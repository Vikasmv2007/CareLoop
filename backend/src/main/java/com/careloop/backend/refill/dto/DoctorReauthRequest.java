package com.careloop.backend.refill.dto;

import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class DoctorReauthRequest {
    @NotNull(message = "Approval flag is required")
    private Boolean approved;

    private String reason;

    private String editedDose;
}
