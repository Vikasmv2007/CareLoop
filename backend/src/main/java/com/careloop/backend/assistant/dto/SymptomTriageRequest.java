package com.careloop.backend.assistant.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class SymptomTriageRequest {
    @NotBlank(message = "Symptom description is required")
    private String symptomText;

    private String language;
}
