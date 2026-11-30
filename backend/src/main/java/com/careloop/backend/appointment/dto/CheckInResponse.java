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
public class CheckInResponse {
    private UUID appointmentId;
    private UUID patientId;
    private String patientName;
    private LocalDate queueDate;
    private String queueToken;
    private int position;
    private int estimatedWaitMinutes;
    private String status;
}
