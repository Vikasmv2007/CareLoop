package com.careloop.backend.admin.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "billing_tariffs")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BillingTariff {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "service_code", nullable = false, unique = true)
    private String serviceCode;

    @Column(name = "service_name", nullable = false)
    private String serviceName;

    @Column(name = "standard_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal standardAmount;

    @Column(nullable = false)
    private String category;
}
