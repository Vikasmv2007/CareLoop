package com.careloop.backend.admin.repository;

import com.careloop.backend.admin.model.AiApproval;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface AiApprovalRepository extends JpaRepository<AiApproval, UUID> {
    List<AiApproval> findAllByOrderByCreatedAtDesc();
}
