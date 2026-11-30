package com.careloop.backend.assistant.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SymptomTriageResponse {
    private boolean emergency;
    private String suggestedDepartment;
    private String guidance;
    private String consultScope;
    private String refundPolicy;
}
