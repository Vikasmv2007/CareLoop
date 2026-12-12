package com.careloop.backend.prescription.repository;

import com.careloop.backend.prescription.model.PrescriptionDocument;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface PrescriptionDocumentRepository extends JpaRepository<PrescriptionDocument, UUID> {
    List<PrescriptionDocument> findByPatientIdOrderByCreatedAtDesc(UUID patientId);
}
