package com.careloop.backend.followup.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CheckInAnswerRequest {
    @NotBlank(message = "Answer is required (WELL or UNWELL)")
    private String answer;
}
