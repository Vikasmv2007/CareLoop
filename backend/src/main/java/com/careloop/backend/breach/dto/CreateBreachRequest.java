package com.careloop.backend.breach.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CreateBreachRequest {
    @NotBlank(message = "Incident title is required")
    private String title;

    private String description;
}
