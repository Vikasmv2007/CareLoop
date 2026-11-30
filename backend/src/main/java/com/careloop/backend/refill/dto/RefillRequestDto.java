package com.careloop.backend.refill.dto;

import com.careloop.backend.prescription.dto.InteractionWarningDto;
import com.careloop.backend.prescription.model.PrescriptionStatus;
import com.careloop.backend.refill.model.RefillStatus;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RefillRequestDto {
    private UUID id;
    private UUID patientId;
    private String patientName;
    private UUID prescriptionId;
    private UUID prescriptionItemId;
    private String medicineName;
    private String dose;
    private PrescriptionStatus prescriptionStatus;
    private LocalDate validUntil;
    private int remainingQuantity;
    private int requestedQuantity;
    private RefillStatus status;
    private String reason;
    private String dispensing;
    private boolean stock;
    private String preferredPharmacy;
    private boolean doctorReauthRequired;
    private boolean doctorReauthorized;
    private List<InteractionWarningDto> interactionWarnings;
    private OffsetDateTime createdAt;
}
