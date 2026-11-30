package com.careloop.backend.refill.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PartnerPharmacyDto {
    private String id;
    private String name;
    private String address;
    private String distance;
    private boolean licensed;
    private boolean inStock;
    private String note;
}
