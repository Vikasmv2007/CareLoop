package com.careloop.backend.patient.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PatientTimelineDto {
    private UUID patientId;
    private String patientName;
    private String allergies;
    private String conditions;
    private boolean careTeamConsentEnabled;
    private List<TimelineEvent> events;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TimelineEvent {
        private String eventType;
        private String title;
        private String detail;
        private String timestamp;
        private String source;
    }
}
