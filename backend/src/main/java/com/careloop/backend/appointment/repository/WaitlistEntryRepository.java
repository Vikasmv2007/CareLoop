package com.careloop.backend.appointment.repository;

import com.careloop.backend.appointment.model.WaitlistEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface WaitlistEntryRepository extends JpaRepository<WaitlistEntry, UUID> {
    Optional<WaitlistEntry> findFirstByDoctorIdAndPreferredDateAndStatusOrderByCreatedAtAsc(
            UUID doctorId, LocalDate preferredDate, String status);
    List<WaitlistEntry> findByPatientIdOrderByCreatedAtDesc(UUID patientId);
}
