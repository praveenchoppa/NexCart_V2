package com.nexcart.order.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

import com.nexcart.order.entity.OrderItem;

public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {

    List<OrderItem> findByOrderIdInAndProductSellerIdOrderByIdAsc(List<Long> orderIds, Long sellerId);
}
