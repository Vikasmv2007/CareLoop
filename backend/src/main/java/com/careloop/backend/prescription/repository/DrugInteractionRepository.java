package com.careloop.backend.prescription.repository;

import com.careloop.backend.prescription.model.DrugInteraction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface DrugInteractionRepository extends JpaRepository<DrugInteraction, UUID> {

    @Query("""
            SELECT d FROM DrugInteraction d
            WHERE (LOWER(d.drugA) = LOWER(:drugA) AND LOWER(d.drugB) = LOWER(:drugB))
               OR (LOWER(d.drugA) = LOWER(:drugB) AND LOWER(d.drugB) = LOWER(:drugA))
            """)
    Optional<DrugInteraction> findPair(@Param("drugA") String drugA, @Param("drugB") String drugB);
}
