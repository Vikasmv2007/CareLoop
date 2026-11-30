package com.careloop.backend.admin.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class DecideAiApprovalRequest {
    @NotBlank(message = "Decision is required (APPROVE, EDIT, or REJECT)")
    private String decision;

    private String editedAction;
}
