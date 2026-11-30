package com.careloop.backend.followup.repository;

import com.careloop.backend.followup.model.Followup;
import com.careloop.backend.followup.model.FollowupStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface FollowupRepository extends JpaRepository<Followup, UUID> {
    List<Followup> findByPatientIdOrderByDueDateAsc(UUID patientId);
    List<Followup> findByStatusOrderByDueDateAsc(FollowupStatus status);
    List<Followup> findByStatusAndDueDateBetween(FollowupStatus status, LocalDate start, LocalDate end);
    List<Followup> findByStatusInAndDueDateBefore(Collection<FollowupStatus> statuses, LocalDate date);
    List<Followup> findByWeekAfterCheckinSentAtIsNull();
}
