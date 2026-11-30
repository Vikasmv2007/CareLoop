package com.careloop.backend.doctor.dto;

import com.careloop.backend.doctor.model.MedicalSystem;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DoctorDto {
    private UUID id;
    private String name;
    private String department;
    private MedicalSystem system;
    private String initials;
}
