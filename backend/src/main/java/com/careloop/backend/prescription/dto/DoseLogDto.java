package com.careloop.backend.prescription.dto;

import com.careloop.backend.prescription.model.DoseStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DoseLogDto {
    private UUID id;
    private UUID prescriptionItemId;
    private String drugName;
    private String dose;
    private OffsetDateTime scheduledAt;
    private DoseStatus status;
    private OffsetDateTime loggedAt;
    private boolean escalationTriggered;
}
