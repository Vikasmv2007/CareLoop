package com.careloop.backend.followup.dto;

import com.careloop.backend.followup.model.MissedVisitReason;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class MissedReasonRequest {
    @NotNull(message = "Reason is required (FEELING_FINE, TOO_FAR, COST, FORGOT, UNWELL)")
    private MissedVisitReason reason;
}
