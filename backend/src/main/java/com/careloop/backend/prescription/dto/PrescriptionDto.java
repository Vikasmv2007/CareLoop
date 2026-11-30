package com.careloop.backend.prescription.dto;

import com.careloop.backend.doctor.model.MedicalSystem;
import com.careloop.backend.prescription.model.PrescriptionStatus;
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
public class PrescriptionDto {
    private UUID id;
    private UUID patientId;
    private String patientName;
    private UUID doctorId;
    private String doctorName;
    private MedicalSystem system;
    private PrescriptionStatus status;
    private LocalDate validUntil;
    private LocalDate followupDate;
    private String followupType;
    private String notes;
    private List<PrescriptionItemDto> items;
    private List<InteractionWarningDto> warnings;
    private OffsetDateTime createdAt;
}
