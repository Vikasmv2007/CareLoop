package com.careloop.backend.appointment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class RescheduleAppointmentRequest {
    @NotNull(message = "New appointment date is required")
    private LocalDate appointmentDate;

    @NotBlank(message = "New slot is required")
    private String slot;
}
