package com.careloop.backend.intake.repository;

import com.careloop.backend.intake.model.DoctorBriefLine;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
public interface DoctorBriefLineRepository extends JpaRepository<DoctorBriefLine, UUID> {
}
