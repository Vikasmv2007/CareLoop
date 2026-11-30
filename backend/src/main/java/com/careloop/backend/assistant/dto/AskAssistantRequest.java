package com.careloop.backend.assistant.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class AskAssistantRequest {
    @NotBlank(message = "Question is required")
    private String question;

    private String language;
}
