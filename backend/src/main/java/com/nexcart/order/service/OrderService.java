package com.nexcart.order.service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.nexcart.cart.entity.Cart;
import com.nexcart.cart.entity.CartItem;
import com.nexcart.cart.repository.CartRepository;
import com.nexcart.exception.BadRequestException;
import com.nexcart.exception.ResourceNotFoundException;
import com.nexcart.order.dto.OrderItemResponseDTO;
import com.nexcart.order.dto.OrderResponseDTO;
import com.nexcart.order.entity.Order;
import com.nexcart.order.entity.OrderItem;
import com.nexcart.order.entity.OrderStatus;
import com.nexcart.order.repository.OrderItemRepository;
import com.nexcart.order.repository.OrderRepository;
import com.nexcart.product.entity.Product;
import com.nexcart.product.enums.ProductStatus;
import com.nexcart.product.repository.ProductRepository;
import com.nexcart.user.entity.User;
import com.nexcart.user.repository.UserRepository;

@Service
public class OrderService {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final CartRepository cartRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;

    public OrderService(
            OrderRepository orderRepository,
            OrderItemRepository orderItemRepository,
            CartRepository cartRepository,
            ProductRepository productRepository,
            UserRepository userRepository) {

        this.orderRepository = orderRepository;
        this.orderItemRepository = orderItemRepository;
        this.cartRepository = cartRepository;
        this.productRepository = productRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public OrderResponseDTO createOrder(String email) {

        User user = userRepository.findLockedByEmail(email)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "User not found!"
                        ));

        Cart cart = cartRepository.findByUserId(user.getId())
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Cart not found!"
                        ));

        if (cart.getItems().isEmpty()) {
            throw new BadRequestException(
                    "Cart is empty!"
            );
        }

        Order order = new Order();
        order.setUser(user);
        order.setStatus(OrderStatus.PLACED);

        Map<Long, Long> quantitiesByProduct = new TreeMap<>();
        for (CartItem item : cart.getItems()) {
            quantitiesByProduct.merge(item.getProduct().getId(), item.getQuantity().longValue(), Long::sum);
        }

        BigDecimal totalAmount = BigDecimal.ZERO;
        for (var entry : quantitiesByProduct.entrySet()) {
            Product product = lockProduct(entry.getKey());

            if (product.getStatus() != ProductStatus.ACTIVE) {
                throw new BadRequestException("Product is not active: " + product.getName());
            }

            if (product.getStock() < entry.getValue()) {
                throw new BadRequestException("Insufficient stock for product: " + product.getName());
            }

            int quantity = entry.getValue().intValue();
            OrderItem orderItem = new OrderItem();
            orderItem.setOrder(order);
            orderItem.setProduct(product);
            orderItem.setPrice(product.getPrice());
            orderItem.setQuantity(quantity);
            order.getItems().add(orderItem);
            totalAmount = totalAmount.add(product.getPrice().multiply(BigDecimal.valueOf(quantity)));
        }

        for (OrderItem item : order.getItems()) {
            Product product = item.getProduct();
            product.setStock(product.getStock() - item.getQuantity());
        }

        order.setTotalAmount(totalAmount);

        orderRepository.save(order);

        cart.getItems().clear();

        return new OrderResponseDTO(
                order.getId(),
                order.getStatus().name(),
                order.getTotalAmount(),
                order.getCreatedAt(),
                order.getItems()
                        .stream()
                        .map(this::toOrderItemResponseDTO)
                        .toList()
        );
    }

    @Transactional(readOnly = true)
    public OrderResponseDTO getOrderById(
            String email,
            Long orderId) {

        Order order = orderRepository
                .findByIdAndUserEmail(orderId, email)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Order not found!"
                        ));

        return new OrderResponseDTO(
                order.getId(),
                order.getStatus().name(),
                order.getTotalAmount(),
                order.getCreatedAt(),
                order.getItems()
                        .stream()
                        .map(this::toOrderItemResponseDTO)
                        .toList()
        );
    }

    @Transactional(readOnly = true)
    public Page<OrderResponseDTO> getUserOrders(
            String email,
            Pageable pageable) {

        return orderRepository
                .findByUserEmail(email, pageable)
                .map(order -> {

                    return new OrderResponseDTO(
                            order.getId(),
                            order.getStatus().name(),
                            order.getTotalAmount(),
                            order.getCreatedAt(),
                            order.getItems()
                                    .stream()
                                    .map(this::toOrderItemResponseDTO)
                                    .toList()
                    );
                });
    }

    @Transactional(readOnly = true)
    public Page<OrderResponseDTO> getOrdersForSeller(String email, Pageable pageable) {
        User seller = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found!"));
        Page<Order> orders = orderRepository.findSellerOrders(seller.getId(), pageable);
        List<Long> orderIds = orders.getContent().stream().map(Order::getId).toList();
        Map<Long, List<OrderItemResponseDTO>> itemsByOrder = new LinkedHashMap<>();
        if (!orderIds.isEmpty()) {
            for (OrderItem item : orderItemRepository.findByOrderIdInAndProductSellerIdOrderByIdAsc(
                    orderIds, seller.getId())) {
                itemsByOrder.computeIfAbsent(item.getOrder().getId(), id -> new ArrayList<>())
                        .add(toOrderItemResponseDTO(item));
            }
        }
        return orders.map(order -> {
            List<OrderItemResponseDTO> items = itemsByOrder.getOrDefault(order.getId(), List.of());
            BigDecimal total = items.stream().map(OrderItemResponseDTO::getSubtotal)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            return new OrderResponseDTO(order.getId(), order.getStatus().name(), total,
                    order.getCreatedAt(), items);
        });
    }

    @Transactional(readOnly = true)
    public Page<OrderResponseDTO> getAllOrders(
            Pageable pageable) {

        return orderRepository
                .findAll(pageable)
                .map(order -> {

                    return new OrderResponseDTO(
                            order.getId(),
                            order.getStatus().name(),
                            order.getTotalAmount(),
                            order.getCreatedAt(),
                            order.getItems()
                                    .stream()
                                    .map(this::toOrderItemResponseDTO)
                                    .toList()
                    );
                });
    }

    @Transactional
    public OrderResponseDTO updateOrderStatus(
            Long orderId,
            OrderStatus newStatus) {

        Order order = orderRepository
                .findLockedById(orderId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Order not found!"
                        ));

        OrderStatus currentStatus =
                order.getStatus();

        if (!isValidTransition(
                currentStatus,
                newStatus)) {

            throw new BadRequestException(
                    "Invalid order status transition!"
            );
        }

        if (newStatus == OrderStatus.CANCELLED) {

            Map<Long, Long> quantitiesByProduct = new TreeMap<>();
            for (OrderItem item : order.getItems()) {
                quantitiesByProduct.merge(item.getProduct().getId(), item.getQuantity().longValue(), Long::sum);
            }
            Map<Product, Integer> restoredStocks = new LinkedHashMap<>();
            for (var entry : quantitiesByProduct.entrySet()) {
                Product product = lockProduct(entry.getKey());
                long restoredStock = product.getStock() + entry.getValue();
                if (restoredStock > Integer.MAX_VALUE) {
                    throw new BadRequestException("Cannot cancel order: restoring stock would exceed the limit for "
                            + product.getName());
                }
                restoredStocks.put(product, (int) restoredStock);
            }
            restoredStocks.forEach(Product::setStock);
        }

        order.setStatus(newStatus);

        return new OrderResponseDTO(
                order.getId(),
                order.getStatus().name(),
                order.getTotalAmount(),
                order.getCreatedAt(),
                order.getItems()
                        .stream()
                        .map(this::toOrderItemResponseDTO)
                        .toList()
        );
    }

    private Product lockProduct(Long productId) {
        return productRepository.findLockedById(productId)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found!"));
    }

    private OrderItemResponseDTO toOrderItemResponseDTO(
            OrderItem orderItem) {

        BigDecimal subtotal =
                orderItem.getPrice()
                        .multiply(
                                BigDecimal.valueOf(
                                        orderItem.getQuantity()
                                )
                        );

        return new OrderItemResponseDTO(
                orderItem.getId(),
                orderItem.getProduct().getId(),
                orderItem.getProduct().getName(),
                orderItem.getPrice(),
                orderItem.getQuantity(),
                subtotal,
                orderItem.getProduct().getSeller().getId(),
                orderItem.getProduct().getSeller().getName()
        );
    }

    private boolean isValidTransition(
            OrderStatus currentStatus,
            OrderStatus newStatus) {

        return switch (currentStatus) {

            case PLACED ->
                    newStatus == OrderStatus.CONFIRMED
                            || newStatus == OrderStatus.CANCELLED;

            case CONFIRMED ->
                    newStatus == OrderStatus.SHIPPED
                            || newStatus == OrderStatus.CANCELLED;

            case SHIPPED ->
                    newStatus == OrderStatus.DELIVERED;

            case DELIVERED, CANCELLED ->
                    false;
        };
    }
}
