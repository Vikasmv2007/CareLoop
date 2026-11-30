package com.careloop.backend.refill.dto;

import com.careloop.backend.refill.model.RefillStatus;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class UpdateDispensingRequest {
    @NotNull(message = "Target refill status is required (READY, PICKED_UP, DELIVERY)")
    private RefillStatus status;
}
