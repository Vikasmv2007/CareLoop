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
public class WaitlistEntryDto {
    private UUID id;
    private UUID patientId;
    private UUID doctorId;
    private LocalDate preferredDate;
    private String preferredSlot;
    private String status;
    private UUID offeredAppointmentId;
}
