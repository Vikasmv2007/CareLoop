package com.careloop.backend.patient.dto;

import com.careloop.backend.consent.dto.ConsentDto;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PatientDataExportDto {
    private OffsetDateTime exportedAt;
    private PatientProfileDto patient;
    private ConsentDto consents;
    private FamilyHelperDto familyHelper;
    private List<Map<String, Object>> appointments;
    private List<Map<String, Object>> intakes;
    private List<Map<String, Object>> documents;
    private List<Map<String, Object>> prescriptions;
    private List<Map<String, Object>> refills;
    private List<Map<String, Object>> followups;
    private List<Map<String, Object>> notifications;
}
