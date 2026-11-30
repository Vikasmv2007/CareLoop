package com.careloop.backend.patient.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FamilyHelperDto {
    private UUID id;

    @NotBlank(message = "Helper name is required")
    private String name;

    @NotBlank(message = "Helper phone is required")
    private String phone;

    @NotBlank(message = "Relationship is required")
    private String relationship;

    private boolean familyConsentEnabled;
}
