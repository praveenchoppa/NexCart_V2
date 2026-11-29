package com.nexcart.order.repository;

import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

import com.nexcart.order.entity.Order;

public interface OrderRepository extends JpaRepository<Order, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Order> findLockedById(Long id);

    Optional<Order> findByIdAndUserEmail(Long id, String email);

    Page<Order> findByUserEmail(String email, Pageable pageable);

    @Query("""
            select o from Order o where exists (
                select i.id from OrderItem i
                where i.order = o and i.product.seller.id = :sellerId
            )
            """)
    Page<Order> findSellerOrders(@Param("sellerId") Long sellerId, Pageable pageable);

}
