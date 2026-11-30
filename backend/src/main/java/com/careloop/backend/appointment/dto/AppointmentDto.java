package com.careloop.backend.appointment.dto;

import com.careloop.backend.appointment.model.AppointmentStatus;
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
public class AppointmentDto {
    private UUID id;
    private UUID patientId;
    private String patientName;
    private UUID doctorId;
    private String doctorName;
    private LocalDate appointmentDate;
    private String slot;
    private AppointmentStatus status;
    private String mode;
    private int risk;
    private List<String> riskReasons;
    private boolean checkedIn;
    private String queueToken;
    private UUID offeredWaitlistPatientId;
}
