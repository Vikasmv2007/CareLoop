package com.careloop.backend.prescription.dto;

import com.careloop.backend.doctor.model.MedicalSystem;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CrossSystemMedicinesDto {
    private UUID patientId;
    private String patientName;
    private MedicalSystem viewerSystem;
    private MedicalSystem otherSystem;
    private List<PrescriptionDto> otherSystemPrescriptions;
    private List<InteractionWarningDto> interactionFlags;
    private String source;
}
