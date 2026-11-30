package com.careloop.backend.prescription.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PrescriptionItemDto {
    private UUID id;
    private String drug;
    private String dose;
    private String frequency;
    private int dosesPerDay;
    private int durationDays;
    private int totalQuantity;
    private int remainingQuantity;
    private boolean refillAllowed;
    private String instructions;
}
