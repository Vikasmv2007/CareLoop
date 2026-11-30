package com.careloop.backend.breach.repository;

import com.careloop.backend.breach.model.Breach;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface BreachRepository extends JpaRepository<Breach, UUID> {
    List<Breach> findAllByOrderByDetectedAtDesc();
}
