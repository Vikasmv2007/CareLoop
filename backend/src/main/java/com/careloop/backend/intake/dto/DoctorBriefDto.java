package com.careloop.backend.intake.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DoctorBriefDto {
    private UUID id;
    private UUID appointmentId;
    private UUID patientId;
    private String patientName;
    private UUID doctorId;
    private String generatorType;
    private boolean faithful;
    private IntakeFormDto rawIntake;
    private List<DoctorBriefLineDto> lines;
    private OffsetDateTime createdAt;
}
