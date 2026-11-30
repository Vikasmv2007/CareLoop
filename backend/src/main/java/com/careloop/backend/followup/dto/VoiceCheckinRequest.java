package com.careloop.backend.followup.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class VoiceCheckinRequest {
    @NotBlank(message = "Language is required (KANNADA or HINGLISH)")
    private String language;

    private boolean recordCall;
    private boolean connectHuman;
}
