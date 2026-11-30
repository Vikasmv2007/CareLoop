package com.careloop.backend.admin.repository;

import com.careloop.backend.admin.model.BillingTariff;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface BillingTariffRepository extends JpaRepository<BillingTariff, UUID> {
    List<BillingTariff> findAllByOrderByServiceCodeAsc();
    Optional<BillingTariff> findByServiceCodeIgnoreCase(String serviceCode);
}
