package com.careloop.backend.refill.dto;

import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class StockToggleRequest {
    @NotNull(message = "Stock availability flag is required")
    private Boolean inStock;
}
