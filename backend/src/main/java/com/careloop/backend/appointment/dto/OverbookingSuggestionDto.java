package com.careloop.backend.appointment.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OverbookingSuggestionDto {
    private UUID doctorId;
    private String doctorName;
    private LocalDate date;
    private int atRiskAppointments;
    private int suggestedExtraSlots;
    private String rule;
    private boolean staffApprovalRequired;
}
