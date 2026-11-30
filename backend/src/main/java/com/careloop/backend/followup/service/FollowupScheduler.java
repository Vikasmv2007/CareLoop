package com.careloop.backend.followup.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDate;

@Component
@RequiredArgsConstructor
@Slf4j
public class FollowupScheduler {

    private final FollowupService followupService;

    @Scheduled(cron = "0 0 * * * *")
    public void processFollowups() {
        int count = followupService.runFollowupMaintenance(LocalDate.now());
        if (count > 0) {
            log.info("Follow-up scheduled maintenance processed {} updates", count);
        }
    }
}
