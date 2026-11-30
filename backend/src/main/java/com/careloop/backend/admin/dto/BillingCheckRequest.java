package com.careloop.backend.admin.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;
import java.util.List;

@Data
public class BillingCheckRequest {
    @NotEmpty(message = "At least one invoice line item is required")
    @Valid
    private List<BillingLineItemInput> items;

    @Data
    public static class BillingLineItemInput {
        @NotBlank(message = "Service code is required")
        private String serviceCode;

        @NotNull(message = "Billed amount is required")
        @DecimalMin(value = "0.0", inclusive = true, message = "Billed amount must be non-negative")
        private BigDecimal billedAmount;
    }
}
