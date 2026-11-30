package com.careloop.backend.consent.repository;

import com.careloop.backend.consent.model.Consent;
import com.careloop.backend.patient.model.Patient;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface ConsentRepository extends JpaRepository<Consent, UUID> {
    Optional<Consent> findByPatient(Patient patient);
    Optional<Consent> findByPatientId(UUID patientId);
}
