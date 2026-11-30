package com.careloop.backend.refill.dto;

import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class PharmacistReviewRequest {
    public enum Decision {
        APPROVE,
        ASK_DOCTOR,
        REJECT
    }

    @NotNull(message = "Decision is required (APPROVE, ASK_DOCTOR, REJECT)")
    private Decision decision;

    private String reason;
}
