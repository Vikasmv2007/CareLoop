package com.careloop.backend.followup.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class VoiceCheckinResponse {
    private UUID followupId;
    private String language;
    private String disclosure;
    private String script;
    private String humanTransferOption;
    private boolean recordingConsentEnabled;
    private boolean recorded;
    private boolean humanRequested;
}
