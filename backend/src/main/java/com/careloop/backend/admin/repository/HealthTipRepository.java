package com.careloop.backend.admin.repository;

import com.careloop.backend.admin.model.HealthTip;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface HealthTipRepository extends JpaRepository<HealthTip, UUID> {
    List<HealthTip> findAllByOrderByTemplateCodeAsc();
    List<HealthTip> findByConditionTagIgnoreCaseOrderByTemplateCodeAsc(String conditionTag);
}
