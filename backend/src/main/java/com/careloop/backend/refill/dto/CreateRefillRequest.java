package com.careloop.backend.refill.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CreateRefillRequest {
    @NotNull(message = "Prescription item ID is required")
    private UUID prescriptionItemId;

    @Min(value = 1, message = "Requested quantity must be at least 1")
    private int quantity;

    private String preferredPharmacy;
}
