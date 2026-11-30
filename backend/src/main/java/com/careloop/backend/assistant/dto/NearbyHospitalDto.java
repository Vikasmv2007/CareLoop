package com.careloop.backend.assistant.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NearbyHospitalDto {
    private String code;
    private String name;
    private String distanceKm;
    private String departments;
    private String emergencyDesk;
    private String hours;
}
