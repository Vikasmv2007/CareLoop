package com.careloop.backend.prescription.dto;

import com.careloop.backend.prescription.model.InteractionSeverity;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InteractionWarningDto {
    private String drugA;
    private String drugB;
    private InteractionSeverity severity;
    private String message;
}
