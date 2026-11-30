package com.careloop.backend.admin.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class HealthTipDto {
    private UUID id;
    private String templateCode;
    private String title;
    private String body;
    private String category;
    private String conditionTag;
    private String approvedBy;
}
