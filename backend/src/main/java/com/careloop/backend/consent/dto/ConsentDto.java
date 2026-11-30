package com.careloop.backend.consent.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ConsentDto {
    private boolean reminders;
    private boolean recording;
    private boolean careTeam;
    private boolean pharmacy;
    private boolean family;
}
