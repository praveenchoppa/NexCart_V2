package com.nexcart.product.dto;

import java.math.BigDecimal;

import com.nexcart.product.enums.ProductStatus;

import jakarta.validation.constraints.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class ProductRequestDTO {
    
    @NotBlank(message = "Product name is required!")
    @Size(max = 100, message = "Product name must not exceed 100 characters!")
    private String name;

    @NotNull(message = "Price is required!")
    @Positive(message = "Price must be a greater than 0!")
    private BigDecimal price;

    @Size(max = 1000, message = "Description must not exceed 1000 characters!")
    private String description;

    @NotNull(message = "Stock is required!")
    @PositiveOrZero(message = "Stock cannot be negative!")
    private Integer stock;

    @NotNull(message = "Product status is required!")
    private ProductStatus status;

    @NotNull(message = "Category ID is required!")
    private Long categoryId;

    private Long version;

    public ProductRequestDTO(String name, BigDecimal price, String description,
                             Integer stock, ProductStatus status, Long categoryId) {
        this.name = name;
        this.price = price;
        this.description = description;
        this.stock = stock;
        this.status = status;
        this.categoryId = categoryId;
    }
}
