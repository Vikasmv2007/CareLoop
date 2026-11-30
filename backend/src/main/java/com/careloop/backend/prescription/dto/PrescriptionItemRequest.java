package com.careloop.backend.prescription.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class PrescriptionItemRequest {
    @NotBlank(message = "Drug name is required")
    private String drug;

    @NotBlank(message = "Dose is required")
    private String dose;

    @NotBlank(message = "Frequency is required")
    private String frequency;

    @Min(value = 1, message = "Doses per day must be at least 1")
    private int dosesPerDay = 1;

    @Min(value = 1, message = "Duration days must be at least 1")
    private int durationDays;

    private boolean refillAllowed;
    private String instructions;
}
