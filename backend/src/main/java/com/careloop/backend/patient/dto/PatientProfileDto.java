package com.careloop.backend.patient.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PatientProfileDto {
    private String id;
    @NotBlank(message = "Name is required")
    private String name;
    @Min(value = 0, message = "Age must be valid")
    private int age;
    @NotBlank(message = "Phone is required")
    private String phone;
    private String allergies;
    private String conditions;
    private String routine;
    private String abhaId;
    private String helperName;
}
