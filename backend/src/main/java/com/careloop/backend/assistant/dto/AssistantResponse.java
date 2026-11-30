package com.careloop.backend.assistant.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AssistantResponse {
    private String answer;
    private String source;
    private boolean emergency;
    private boolean refused;
    private boolean blockedAttack;
    private String language;
    private String disclaimer;
}
