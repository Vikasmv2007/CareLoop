package com.careloop.backend.prescription.dto;

import com.careloop.backend.doctor.model.MedicalSystem;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PrescriptionExplanationDto {
    private UUID prescriptionId;
    private String doctorName;
    private MedicalSystem system;
    private LocalDate validUntil;
    private List<ItemExplanation> items;
    private String safetyNotice;
    private String source;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ItemExplanation {
        private String drug;
        private String plainLanguageSummary;
        private String timingAndRefillNote;
    }
}
