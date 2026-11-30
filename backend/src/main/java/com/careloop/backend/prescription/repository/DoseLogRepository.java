package com.careloop.backend.prescription.repository;

import com.careloop.backend.prescription.model.DoseLog;
import com.careloop.backend.prescription.model.DoseStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface DoseLogRepository extends JpaRepository<DoseLog, UUID> {
    List<DoseLog> findByPatientIdOrderByScheduledAtAsc(UUID patientId);
    List<DoseLog> findByPrescriptionItemIdAndStatusInOrderByScheduledAtDesc(
            UUID prescriptionItemId, Collection<DoseStatus> statuses);
}
