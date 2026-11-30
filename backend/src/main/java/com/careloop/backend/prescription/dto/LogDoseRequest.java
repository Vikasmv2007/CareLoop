package com.careloop.backend.prescription.dto;

import com.careloop.backend.prescription.model.DoseStatus;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class LogDoseRequest {
    @NotNull(message = "Status is required (TAKEN or MISSED)")
    private DoseStatus status;
}
