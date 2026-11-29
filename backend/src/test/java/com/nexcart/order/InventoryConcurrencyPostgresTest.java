package com.nexcart.order;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import javax.sql.DataSource;
import jakarta.persistence.EntityManager;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.nexcart.cart.dto.AddToCartRequestDTO;
import com.nexcart.cart.dto.UpdateCartItemRequestDTO;
import com.nexcart.cart.service.CartService;
import com.nexcart.category.entity.Category;
import com.nexcart.category.repository.CategoryRepository;
import com.nexcart.exception.BadRequestException;
import com.nexcart.exception.ResourceNotFoundException;
import com.nexcart.order.entity.OrderStatus;
import com.nexcart.order.service.OrderService;
import com.nexcart.product.dto.ProductRequestDTO;
import com.nexcart.product.enums.ProductStatus;
import com.nexcart.product.service.ProductService;
import com.nexcart.user.entity.User;
import com.nexcart.user.entity.UserRole;
import com.nexcart.user.repository.UserRepository;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "NEXCART_TEST_POSTGRES_URL", matches = "jdbc:postgresql:.*")
@TestPropertySource(properties = {
    "spring.datasource.url=${NEXCART_TEST_POSTGRES_URL}",
    "spring.datasource.driver-class-name=org.postgresql.Driver",
    "spring.datasource.username=${NEXCART_TEST_POSTGRES_USER}",
    "spring.datasource.password=${NEXCART_TEST_POSTGRES_PASSWORD:}",
    "spring.jpa.hibernate.ddl-auto=create-drop",
    "spring.jpa.properties.hibernate.default_schema=nexcart_concurrency_test",
    "spring.jpa.properties.hibernate.hbm2ddl.create_namespaces=true",
    "spring.datasource.hikari.connection-init-sql=SET search_path TO nexcart_concurrency_test"
})
class InventoryConcurrencyPostgresTest {

    @Autowired private CartService carts;
    @Autowired private MockMvc mvc;
    @Autowired private OrderService orders;
    @Autowired private ProductService products;
    @Autowired private UserRepository users;
    @Autowired private CategoryRepository categories;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private DataSource dataSource;
    @Autowired private EntityManager entityManager;
    @Autowired private PlatformTransactionManager transactions;

    private User buyer;
    private User seller;
    private Long categoryId;

    @BeforeEach
    void fixtures() {
        migrate();
        buyer = saveUser();
        seller = saveUser();
        categoryId = categories.save(new Category(UUID.randomUUID().toString(), null)).getId();
    }

    @Test
    void registrationPersistsRequiredTimestampsAndNewUserCanLogIn() throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        mvc.perform(post("/api/auth/register").contentType("application/json").content("""
                {"name":"New buyer","email":"%s","password":"test-registration-password"}
                """.formatted(email)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("USER"))
                .andExpect(jsonPath("$.email").value(email)).andExpect(jsonPath("$.token").doesNotExist());
        User persisted = users.findByEmail(email).orElseThrow();
        assertThat(persisted.getCreatedAt()).isNotNull();
        assertThat(persisted.getUpdatedAt()).isEqualTo(persisted.getCreatedAt());
        mvc.perform(post("/api/auth/login").contentType("application/json").content("""
                {"email":"%s","password":"test-registration-password"}
                """.formatted(email)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void sellerPageGroupsAllOwnedLinesAndExcludesOtherSellers() {
        long first = product("Seller item one", 3);
        long second = product("Seller item two", 3);
        User other = saveUser();
        long otherProduct = products.createProduct(other.getEmail(), request("Other seller item", 2)).getId();
        add(buyer, first, 1);
        add(buyer, second, 2);
        add(buyer, otherProduct, 1);
        long groupedOrder = checkout(buyer);
        add(buyer, first, 1);
        long nextOrder = checkout(buyer);

        var page = orders.getOrdersForSeller(seller.getEmail(), PageRequest.of(0, 1, Sort.by("id")));
        assertThat(page.getTotalElements()).isEqualTo(2);
        assertThat(page.getContent()).singleElement().satisfies(order -> {
            assertThat(order.getOrderId()).isEqualTo(groupedOrder);
            assertThat(order.getItems()).extracting(item -> item.getProductId()).containsExactly(first, second);
            assertThat(order.getTotalAmount()).isEqualByComparingTo("30.00");
        });
        assertThat(orders.getOrdersForSeller(seller.getEmail(), page.nextPageable()).getContent())
                .singleElement().satisfies(order -> assertThat(order.getOrderId()).isEqualTo(nextOrder));
    }

    @Test
    void sameCartCanOnlyBeCheckedOutOnce() throws Exception {
        long product = product("Shared cart", 2);
        add(buyer, product, 1);
        assertThat(compete(() -> checkout(buyer), () -> checkout(buyer)))
                .isInstanceOf(BadRequestException.class).hasMessage("Cart is empty!");
        assertThat(orderCount(buyer)).isEqualTo(1);
        assertThat(cartSize(buyer)).isZero();
        assertThat(stock(product)).isEqualTo(1);
    }

    @Test
    void lastUnitGoesToOnlyOneBuyer() throws Exception {
        User other = saveUser();
        long product = product("Last unit", 1);
        add(buyer, product, 1);
        add(other, product, 1);
        assertThat(compete(() -> checkout(buyer), () -> checkout(other)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Insufficient stock");
        assertThat(orderCount(buyer)).isEqualTo(1);
        assertThat(orderCount(other)).isZero();
        assertThat(cartSize(other)).isEqualTo(1);
        assertThat(stock(product)).isZero();
    }

    @ParameterizedTest
    @ValueSource(strings = {"add", "update", "remove"})
    void cartMutationWaitsForCheckout(String operation) throws Exception {
        long product = product("Cart mutation", 3);
        add(buyer, product, 1);
        long item = itemId(buyer);
        Throwable result = compete(() -> checkout(buyer), () -> {
            switch (operation) {
                case "add" -> add(buyer, product, 1);
                case "update" -> carts.updateCartItem(buyer.getEmail(), item, new UpdateCartItemRequestDTO(2));
                case "remove" -> carts.removeFromCart(buyer.getEmail(), item);
                default -> throw new AssertionError(operation);
            }
        });
        if (operation.equals("add")) {
            assertThat(result).isNull();
            assertThat(cartSize(buyer)).isEqualTo(1);
            assertThat(itemId(buyer)).isNotEqualTo(item);
        } else {
            assertThat(result).isInstanceOf(ResourceNotFoundException.class).hasMessage("Cart item not found!");
            assertThat(cartSize(buyer)).isZero();
        }
        assertThat(orderCount(buyer)).isEqualTo(1);
        assertThat(stock(product)).isEqualTo(2);
    }

    @Test
    void concurrentFirstAddsShareOneCartAndOneLine() throws Exception {
        long product = product("First adds", 3);
        assertThat(compete(() -> add(buyer, product, 1), () -> add(buyer, product, 1))).isNull();
        assertThat(cartSize(buyer)).isEqualTo(1);
        assertThat(quantity(itemId(buyer))).isEqualTo(2);
        assertThatThrownBy(() -> duplicateLine(itemId(buyer))).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void simultaneousCancellationRestoresStockOnce() throws Exception {
        long product = product("Cancellation", 3);
        add(buyer, product, 2);
        long order = checkout(buyer);
        assertThat(compete(() -> cancel(order), () -> cancel(order)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Invalid");
        assertThat(stock(product)).isEqualTo(3);
        assertThat(orderStatus(order)).isEqualTo("CANCELLED");
    }

    @Test
    void cancellationOverflowLeavesEveryProductAndOrderUnchanged() {
        long first = product("Restorable", 2);
        long second = product("Stock at limit", 2);
        add(buyer, first, 1);
        add(buyer, second, 1);
        long order = checkout(buyer);
        ProductRequestDTO edit = request("Stock at limit", Integer.MAX_VALUE);
        edit.setVersion(products.getProductById(second).getVersion());
        products.updateProduct(seller.getEmail(), second, edit);

        assertThatThrownBy(() -> cancel(order)).isInstanceOf(BadRequestException.class)
                .hasMessage("Cannot cancel order: restoring stock would exceed the limit for Stock at limit");
        assertThat(stock(first)).isEqualTo(1);
        assertThat(stock(second)).isEqualTo(Integer.MAX_VALUE);
        assertThat(orderStatus(order)).isEqualTo("PLACED");

        edit.setStock(1);
        edit.setVersion(products.getProductById(second).getVersion());
        products.updateProduct(seller.getEmail(), second, edit);
        cancel(order);
        assertThat(stock(first)).isEqualTo(2);
        assertThat(stock(second)).isEqualTo(2);
        assertThat(orderStatus(order)).isEqualTo("CANCELLED");
    }

    @Test
    void staleSellerUpdateCannotUndoCheckout() throws Exception {
        long product = product("Seller stock", 1);
        ProductRequestDTO edit = request("Seller stock", 1);
        edit.setVersion(products.getProductById(product).getVersion());
        add(buyer, product, 1);
        assertThat(compete(() -> checkout(buyer), () -> products.updateProduct(seller.getEmail(), product, edit)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("stale");
        assertThat(stock(product)).isZero();
    }

    @Test
    void insufficientProductLeavesWholeCartAndInventoryUnchanged() {
        long available = product("Available", 3);
        long insufficient = product("Insufficient", 1);
        add(buyer, available, 1);
        add(buyer, insufficient, 2);
        assertInsufficientStock();
        assertThat(cartSize(buyer)).isEqualTo(2);
        assertThat(stock(available)).isEqualTo(3);
        assertThat(stock(insufficient)).isEqualTo(1);
    }

    @Test
    void legacyLinesAreValidatedInAggregateAndMigrationCombinesThem() {
        long product = product("Legacy duplicate", 3);
        add(buyer, product, 2);
        long item = itemId(buyer);
        jdbc.execute("DROP INDEX uk_cart_item_cart_product");
        try {
            duplicateLine(item);
            assertInsufficientStock();
            assertThat(cartSize(buyer)).isEqualTo(2);
            assertThat(stock(product)).isEqualTo(3);
        } finally {
            migrate();
        }
        assertThat(cartSize(buyer)).isEqualTo(1);
        assertThat(quantity(item)).isEqualTo(4);
        assertThatThrownBy(() -> duplicateLine(item)).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void migrationBackfillsPreVersionSchemaAndChecksExistingIndex() throws Exception {
        try (var connection = dataSource.getConnection(); var sql = connection.createStatement()) {
            sql.execute("CREATE TEMP TABLE product (id bigint PRIMARY KEY)");
            sql.execute("CREATE TEMP TABLE cart_item (id bigint PRIMARY KEY, cart_id bigint NOT NULL, "
                    + "product_id bigint NOT NULL, quantity integer NOT NULL)");
            try {
                sql.execute("INSERT INTO product VALUES (1)");
                sql.execute("INSERT INTO cart_item VALUES (1, 1, 1, 2), (2, 1, 1, 3)");
                sql.execute("CREATE INDEX uk_cart_item_cart_product ON cart_item (product_id)");
                var migration = new ResourceDatabasePopulator(new ClassPathResource("db/manual/inventory-concurrency.sql"));
                assertThatThrownBy(() -> migration.populate(connection))
                        .hasStackTraceContaining("cart_product_unique_index_definition_must_match");
                sql.execute("ROLLBACK");
                try (var rows = sql.executeQuery("SELECT count(*) FROM cart_item")) {
                    assertThat(rows.next()).isTrue();
                    assertThat(rows.getInt(1)).isEqualTo(2);
                }
                sql.execute("DROP INDEX pg_temp.uk_cart_item_cart_product");
                sql.execute("UPDATE cart_item SET quantity = 0 WHERE id = 1");
                assertThatThrownBy(() -> migration.populate(connection))
                        .hasStackTraceContaining("cart_quantities_must_be_positive");
                sql.execute("ROLLBACK");
                sql.execute("UPDATE cart_item SET quantity = 2147483647 WHERE id = 1");
                assertThatThrownBy(() -> migration.populate(connection))
                        .hasStackTraceContaining("aggregated_cart_quantities_must_fit_integer");
                sql.execute("ROLLBACK");
                sql.execute("UPDATE cart_item SET quantity = 2 WHERE id = 1");
                migration.populate(connection);
                migration.populate(connection);
                try (var rows = sql.executeQuery("SELECT id, quantity FROM cart_item")) {
                    assertThat(rows.next()).isTrue();
                    assertThat(rows.getLong(1)).isEqualTo(1L);
                    assertThat(rows.getInt(2)).isEqualTo(5);
                    assertThat(rows.next()).isFalse();
                }
                try (var rows = sql.executeQuery("SELECT version FROM product")) {
                    assertThat(rows.next()).isTrue();
                    assertThat(rows.getObject(1, Long.class)).isEqualTo(0L);
                }
            } finally {
                sql.execute("ROLLBACK");
                sql.execute("DROP TABLE pg_temp.cart_item, pg_temp.product");
            }
        }
    }

    @Test
    void failureAfterCheckoutAndCancellationFlushRollsBackTheirWrites() {
        long product = product("Rollback", 3);
        add(buyer, product, 2);
        failAfterWrites(() -> {
            long order = checkout(buyer);
            entityManager.flush();
            assertThat(orderCount(buyer)).isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT count(*) FROM order_item WHERE order_id = ?", Integer.class, order))
                    .isEqualTo(1);
            assertThat(cartSize(buyer)).isZero();
            assertThat(stock(product)).isEqualTo(1);
        });
        assertThat(orderCount(buyer)).isZero();
        assertThat(cartSize(buyer)).isEqualTo(1);
        assertThat(stock(product)).isEqualTo(3);

        long order = checkout(buyer);
        failAfterWrites(() -> {
            cancel(order);
            entityManager.flush();
            assertThat(stock(product)).isEqualTo(3);
            assertThat(orderStatus(order)).isEqualTo("CANCELLED");
        });
        assertThat(stock(product)).isEqualTo(1);
        assertThat(orderStatus(order)).isEqualTo("PLACED");
    }

    private void assertInsufficientStock() {
        assertThatThrownBy(() -> checkout(buyer))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Insufficient stock");
        assertThat(orderCount(buyer)).isZero();
    }

    private void failAfterWrites(Runnable action) {
        assertThatThrownBy(() -> new TransactionTemplate(transactions).executeWithoutResult(status -> {
            action.run();
            throw new IllegalStateException("Stop after database writes");
        })).hasMessage("Stop after database writes");
    }

    private Throwable compete(Runnable first, Runnable second) throws Exception {
        var executor = Executors.newFixedThreadPool(2);
        var writesReady = new CountDownLatch(1);
        var secondConnected = new CountDownLatch(1);
        var releaseFirst = new CountDownLatch(1);
        var secondPid = new AtomicInteger();
        try {
            var firstResult = executor.submit(() -> new TransactionTemplate(transactions).executeWithoutResult(status -> {
                first.run();
                entityManager.flush();
                writesReady.countDown();
                await(releaseFirst);
            }));
            await(writesReady);
            var secondResult = executor.submit(() -> catchThrowable(() ->
                    new TransactionTemplate(transactions).executeWithoutResult(status -> {
                        secondPid.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                        secondConnected.countDown();
                        second.run();
                    })));
            await(secondConnected);
            awaitDatabaseLock(secondPid.get());
            releaseFirst.countDown();
            firstResult.get(10, TimeUnit.SECONDS);
            return secondResult.get(10, TimeUnit.SECONDS);
        } finally {
            releaseFirst.countDown();
            executor.shutdownNow();
            assertThat(executor.awaitTermination(15, TimeUnit.SECONDS)).isTrue();
        }
    }

    private void awaitDatabaseLock(int pid) throws InterruptedException {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(8);
        while (System.nanoTime() < deadline) {
            if (Boolean.TRUE.equals(jdbc.queryForObject(
                    "SELECT cardinality(pg_blocking_pids(?)) > 0", Boolean.class, pid))) {
                return;
            }
            Thread.sleep(20);
        }
        throw new AssertionError("The competing PostgreSQL transaction did not wait on a database lock");
    }

    private static void await(CountDownLatch latch) {
        try {
            assertThat(latch.await(20, TimeUnit.SECONDS)).isTrue();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new AssertionError(ex);
        }
    }

    private void migrate() {
        new ResourceDatabasePopulator(new ClassPathResource("db/manual/inventory-concurrency.sql"))
                .execute(dataSource);
    }

    private User saveUser() {
        User user = new User();
        user.setName("Test user");
        user.setEmail(UUID.randomUUID() + "@example.test");
        user.setPassword("unused-test-password");
        user.setRole(UserRole.USER);
        user.setCreatedAt(LocalDateTime.now());
        user.setUpdatedAt(LocalDateTime.now());
        return users.save(user);
    }

    private ProductRequestDTO request(String name, int stock) {
        return new ProductRequestDTO(name, new BigDecimal("10.00"), null, stock, ProductStatus.ACTIVE, categoryId);
    }

    private long product(String name, int stock) {
        return products.createProduct(seller.getEmail(), request(name, stock)).getId();
    }

    private void add(User user, long product, int quantity) {
        carts.addToCart(user.getEmail(), new AddToCartRequestDTO(product, quantity));
    }

    private long checkout(User user) {
        return orders.createOrder(user.getEmail()).getOrderId();
    }

    private void cancel(long order) {
        orders.updateOrderStatus(order, OrderStatus.CANCELLED);
    }

    private String orderStatus(long order) {
        return orders.getOrderById(buyer.getEmail(), order).getStatus();
    }

    private int stock(long product) {
        return products.getProductById(product).getStock();
    }

    private int orderCount(User user) {
        return jdbc.queryForObject("SELECT count(*) FROM orders WHERE user_id = ?", Integer.class, user.getId());
    }

    private int cartSize(User user) {
        return carts.getCart(user.getEmail()).getItems().size();
    }

    private long itemId(User user) {
        return jdbc.queryForObject("""
                SELECT item.id FROM cart_item item JOIN cart ON cart.id = item.cart_id WHERE cart.user_id = ?
                """, Long.class, user.getId());
    }

    private int quantity(long item) {
        return jdbc.queryForObject("SELECT quantity FROM cart_item WHERE id = ?", Integer.class, item);
    }

    private void duplicateLine(long item) {
        jdbc.update("""
                INSERT INTO cart_item (cart_id, product_id, quantity)
                SELECT cart_id, product_id, quantity FROM cart_item WHERE id = ?
                """, item);
    }
}
