package com.careloop.backend.intake.repository;

import com.careloop.backend.intake.model.DoctorBrief;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface DoctorBriefRepository extends JpaRepository<DoctorBrief, UUID> {
    Optional<DoctorBrief> findByAppointmentId(UUID appointmentId);
    List<DoctorBrief> findByPatientId(UUID patientId);
}
