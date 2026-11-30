package com.careloop.backend.intake.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class SubmitIntakeRequest {
    private UUID appointmentId;

    @NotBlank(message = "Chief complaint is required")
    private String complaint;

    @NotBlank(message = "Duration is required")
    private String duration;

    private String severity;
    private String allergies;
    private String medicines;
    private String history;
    private String recentChanges;
    private String sleepPattern;
    private String appetite;
    private String concerns;
}
