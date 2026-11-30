package com.careloop.backend.patient.repository;

import com.careloop.backend.patient.model.FamilyHelper;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface FamilyHelperRepository extends JpaRepository<FamilyHelper, UUID> {
    Optional<FamilyHelper> findByPatientId(UUID patientId);
}
