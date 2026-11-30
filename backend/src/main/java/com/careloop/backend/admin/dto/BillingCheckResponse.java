package com.careloop.backend.admin.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BillingCheckResponse {
    private BigDecimal totalBilled;
    private BigDecimal totalExpected;
    private BigDecimal totalVariance;
    private String overallStatus;
    private List<BillingCheckLineResult> results;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BillingCheckLineResult {
        private String serviceCode;
        private String serviceName;
        private BigDecimal billedAmount;
        private BigDecimal standardAmount;
        private BigDecimal variance;
        private String status;
        private String note;
    }
}
