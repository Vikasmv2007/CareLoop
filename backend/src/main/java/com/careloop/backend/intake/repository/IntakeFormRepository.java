package com.careloop.backend.intake.repository;

import com.careloop.backend.intake.model.IntakeForm;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface IntakeFormRepository extends JpaRepository<IntakeForm, UUID> {
    List<IntakeForm> findByPatientIdOrderByCreatedAtDesc(UUID patientId);
    Optional<IntakeForm> findFirstByAppointmentIdOrderByCreatedAtDesc(UUID appointmentId);
    Optional<IntakeForm> findFirstByPatientIdOrderByCreatedAtDesc(UUID patientId);
}
