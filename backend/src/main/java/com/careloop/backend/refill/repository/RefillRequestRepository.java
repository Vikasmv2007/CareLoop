package com.careloop.backend.refill.repository;

import com.careloop.backend.refill.model.RefillRequest;
import com.careloop.backend.refill.model.RefillStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface RefillRequestRepository extends JpaRepository<RefillRequest, UUID> {
    List<RefillRequest> findByPatientIdOrderByCreatedAtDesc(UUID patientId);
    List<RefillRequest> findAllByOrderByCreatedAtDesc();
    boolean existsByPrescriptionItemIdAndStatusIn(UUID prescriptionItemId, Collection<RefillStatus> statuses);
}
