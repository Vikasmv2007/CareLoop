package com.careloop.backend.admin.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PermissionMatrixItemDto {
    private String role;
    private List<String> allowedTools;
    private List<String> blockedTools;
    private String enforcementRule;
}
