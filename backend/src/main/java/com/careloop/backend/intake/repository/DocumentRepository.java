package com.careloop.backend.intake.repository;

import com.careloop.backend.intake.model.Document;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface DocumentRepository extends JpaRepository<Document, UUID> {
    List<Document> findByPatientIdOrderByCreatedAtDesc(UUID patientId);
    List<Document> findByIntakeFormId(UUID intakeFormId);
}
