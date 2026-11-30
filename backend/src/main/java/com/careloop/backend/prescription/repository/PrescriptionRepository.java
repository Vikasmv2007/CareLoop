package com.careloop.backend.prescription.repository;

import com.careloop.backend.prescription.model.Prescription;
import com.careloop.backend.prescription.model.PrescriptionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface PrescriptionRepository extends JpaRepository<Prescription, UUID> {
    List<Prescription> findByPatientIdOrderByCreatedAtDesc(UUID patientId);
    List<Prescription> findByPatientIdAndStatus(UUID patientId, PrescriptionStatus status);
}
