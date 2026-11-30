package com.careloop.backend.appointment.repository;

import com.careloop.backend.appointment.model.QueueToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface QueueTokenRepository extends JpaRepository<QueueToken, UUID> {
    Optional<QueueToken> findByAppointmentId(UUID appointmentId);
    List<QueueToken> findByPatientId(UUID patientId);
    List<QueueToken> findByQueueDateOrderByTokenNumberAsc(LocalDate queueDate);
    long countByQueueDateAndStatus(LocalDate queueDate, String status);
    Optional<QueueToken> findTopByQueueDateOrderByTokenNumberDesc(LocalDate queueDate);
}
