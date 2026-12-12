package com.careloop.backend.research.repository;

import com.careloop.backend.research.model.WebResearchLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface WebResearchLogRepository extends JpaRepository<WebResearchLog, UUID> {
    List<WebResearchLog> findTop20ByUserIdOrderByCreatedAtDesc(UUID userId);
}
