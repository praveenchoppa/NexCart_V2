package com.nexcart.product.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.nexcart.category.entity.Category;
import com.nexcart.category.repository.CategoryRepository;
import com.nexcart.product.dto.ProductRequestDTO;
import com.nexcart.product.entity.Product;
import com.nexcart.product.enums.ProductStatus;
import com.nexcart.product.repository.ProductRepository;
import com.nexcart.product.service.CloudinaryService;
import com.nexcart.user.entity.User;
import com.nexcart.user.entity.UserRole;
import com.nexcart.user.repository.UserRepository;

import jakarta.persistence.EntityManager;

@SpringBootTest
@Transactional
@org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
class ProductControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private CloudinaryService cloudinaryService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private EntityManager entityManager;

    private User seller;
    private User otherUser;
    private Category category;
    private Product sellerProduct;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        seller = saveUser("seller@test.com", "Seller One", UserRole.USER);
        otherUser = saveUser("other@test.com", "Other User", UserRole.USER);

        category = categoryRepository.save(new Category("Books", "Used books"));

        sellerProduct = new Product();
        sellerProduct.setName("Seller Listing");
        sellerProduct.setPrice(new BigDecimal("25.00"));
        sellerProduct.setDescription("Good condition");
        sellerProduct.setStock(1);
        sellerProduct.setStatus(ProductStatus.ACTIVE);
        sellerProduct.setCategory(category);
        sellerProduct.setSeller(seller);
        sellerProduct = productRepository.save(sellerProduct);
    }

    @Test
    @WithMockUser(username = "seller@test.com", roles = "USER")
    void createProduct_assignsAuthenticatedUserAsSeller() throws Exception {
        ProductRequestDTO request = new ProductRequestDTO(
                "Desk Lamp",
                new BigDecimal("15.00"),
                "Working lamp",
                1,
                ProductStatus.ACTIVE,
                category.getId()
        );

        ObjectNode body = objectMapper.valueToTree(request);
        body.remove("version");
        mockMvc.perform(post("/api/products")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Desk Lamp"))
                .andExpect(jsonPath("$.sellerId").value(seller.getId()))
                .andExpect(jsonPath("$.sellerName").value("Seller One"));
    }

    @Test
    @WithMockUser(username = "seller@test.com", roles = "USER")
    void updateOwnProduct_succeeds() throws Exception {
        ProductRequestDTO request = new ProductRequestDTO(
                "Updated Listing",
                new BigDecimal("30.00"),
                "Updated",
                2,
                ProductStatus.ACTIVE,
                category.getId()
        );

        String path = "/api/products/" + sellerProduct.getId();
        String original = mockMvc.perform(get(path)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        long version = objectMapper.readTree(original).required("version").longValue();
        request.setVersion(version);

        mockMvc.perform(put(path)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Updated Listing"))
                .andExpect(jsonPath("$.sellerId").value(seller.getId()))
                .andExpect(jsonPath("$.version").value(version + 1));

        mockMvc.perform(put(path).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Product version is missing or stale. Reload the product and retry."));

        ObjectNode body = objectMapper.valueToTree(request);
        body.remove("version");
        mockMvc.perform(put(path).contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.message").value("Product version is missing or stale. Reload the product and retry."));
    }

    @Test
    @WithMockUser(username = "other@test.com", roles = "USER")
    void updateAnotherUsersProduct_returns403() throws Exception {
        ProductRequestDTO request = new ProductRequestDTO(
                "Stolen Update",
                new BigDecimal("30.00"),
                "Updated",
                2,
                ProductStatus.ACTIVE,
                category.getId()
        );

        mockMvc.perform(put("/api/products/" + sellerProduct.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.message").value("Access denied!"));
    }

    @Test
    @WithMockUser(username = "seller@test.com", roles = "USER")
    void deleteOwnProduct_succeeds() throws Exception {
        mockMvc.perform(delete("/api/products/" + sellerProduct.getId()))
                .andExpect(status().isNoContent());
    }

    @Test
    @WithMockUser(username = "other@test.com", roles = "USER")
    void deleteAnotherUsersProduct_returns403() throws Exception {
        mockMvc.perform(delete("/api/products/" + sellerProduct.getId()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
    }

    @Test
    @WithMockUser(username = "seller@test.com", roles = "USER")
    void getMyProducts_returnsOnlyAuthenticatedUsersListings() throws Exception {
        Product otherListing = new Product();
        otherListing.setName("Other Listing");
        otherListing.setPrice(new BigDecimal("10.00"));
        otherListing.setStock(1);
        otherListing.setStatus(ProductStatus.ACTIVE);
        otherListing.setCategory(category);
        otherListing.setSeller(otherUser);
        productRepository.save(otherListing);

        mockMvc.perform(get("/api/products/my"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].id").value(sellerProduct.getId()))
                .andExpect(jsonPath("$.content[0].sellerId").value(seller.getId()));
    }

    @Test
    @WithMockUser(username = "buyer@test.com", roles = "USER")
    void getProductById_stillWorksAndIncludesSellerInfo() throws Exception {
        saveUser("buyer@test.com", "Buyer", UserRole.USER);

        mockMvc.perform(get("/api/products/" + sellerProduct.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(sellerProduct.getId()))
                .andExpect(jsonPath("$.sellerId").value(seller.getId()))
                .andExpect(jsonPath("$.sellerName").value("Seller One"));
    }

    @ParameterizedTest
    @CsvSource({"price, Price is required!", "stock, Stock is required!"})
    @WithMockUser(username = "seller@test.com", roles = "USER")
    void createAndUpdateProduct_rejectMissingRequiredFields(String field, String message)
            throws Exception {
        var request = objectMapper.createObjectNode()
                .put("name", "Desk Lamp")
                .put("price", new BigDecimal("15.00"))
                .put("stock", 1)
                .put("status", "ACTIVE")
                .put("categoryId", category.getId());
        request.remove(field);
        String body = objectMapper.writeValueAsString(request);

        mockMvc.perform(post("/api/products").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.message").value(message))
                .andExpect(jsonPath("$.path").value("/api/products"));

        String updatePath = "/api/products/" + sellerProduct.getId();
        mockMvc.perform(put(updatePath).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.message").value(message))
                .andExpect(jsonPath("$.path").value(updatePath));
    }

    @ParameterizedTest
    @EnumSource(value = ProductStatus.class, names = {"INACTIVE", "DISCONTINUED"})
    @WithMockUser(username = "other@test.com", roles = "USER")
    void addToCart_rejectsNonActiveProduct(ProductStatus productStatus) throws Exception {
        sellerProduct.setStatus(productStatus);

        mockMvc.perform(post("/api/cart/items")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(cartItemBody()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Only active products can be added to the cart!"));

        mockMvc.perform(get("/api/cart")).andExpect(status().isNotFound());
    }

    @ParameterizedTest
    @EnumSource(ProductStatus.class)
    @WithMockUser(username = "other@test.com", roles = "USER")
    void checkout_requiresProductToStillBeActive(ProductStatus productStatus) throws Exception {
        mockMvc.perform(post("/api/cart/items")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(cartItemBody()))
                .andExpect(status().isOk());

        sellerProduct.setStatus(productStatus);
        productRepository.flush();
        // Reload the cart in checkout as a separate HTTP request would.
        entityManager.clear();

        if (productStatus == ProductStatus.ACTIVE) {
            mockMvc.perform(post("/api/orders"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.status").value("PLACED"));
            return;
        }

        mockMvc.perform(post("/api/orders"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Product is not active: Seller Listing"));

        mockMvc.perform(get("/api/cart"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].quantity").value(1));
    }

    private String cartItemBody() throws Exception {
        return objectMapper.writeValueAsString(objectMapper.createObjectNode()
                .put("productId", sellerProduct.getId())
                .put("quantity", 1));
    }

    @Test
    @WithMockUser(username = "seller@test.com")
    void uploadedImagesAreRetrievableInOrderAndDeletionRemovesTheSavedImage() throws Exception {
        when(cloudinaryService.upload(any())).thenReturn(
                Map.of("secure_url", "https://example.test/first.jpg", "public_id", "test/first"),
                Map.of("secure_url", "https://example.test/second.jpg", "public_id", "test/second"));
        String path = "/api/products/" + sellerProduct.getId() + "/images";
        var file = new MockMultipartFile("image", "test.jpg", "image/jpeg", new byte[]{1});

        mockMvc.perform(get(path)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        String uploaded = mockMvc.perform(multipart(path).file(file)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        mockMvc.perform(multipart(path).file(file)).andExpect(status().isCreated());
        entityManager.flush();
        entityManager.clear();

        mockMvc.perform(get(path)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].imageUrl").value("https://example.test/first.jpg"))
                .andExpect(jsonPath("$[0].productId").value(sellerProduct.getId()))
                .andExpect(jsonPath("$[0].publicId").doesNotExist())
                .andExpect(jsonPath("$[1].imageUrl").value("https://example.test/second.jpg"));
        long id = objectMapper.readTree(uploaded).get("id").asLong();
        mockMvc.perform(delete(path + "/" + id)).andExpect(status().isNoContent());
        mockMvc.perform(get(path)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].imageUrl").value("https://example.test/second.jpg"));
    }

    @Test
    void anonymousUsersCannotReadProductImages() throws Exception {
        mockMvc.perform(get("/api/products/" + sellerProduct.getId() + "/images"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "other@test.com")
    void buyerCanReadImagesButCannotUploadForAnotherSeller() throws Exception {
        String path = "/api/products/" + sellerProduct.getId() + "/images";
        mockMvc.perform(get(path)).andExpect(status().isOk());
        mockMvc.perform(multipart(path).file(new MockMultipartFile("image", "test.jpg", "image/jpeg", new byte[]{1})))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/products/9223372036854775807/images")).andExpect(status().isNotFound());
    }

    private User saveUser(String email, String name, UserRole role) {
        User user = new User();
        user.setEmail(email);
        user.setName(name);
        user.setPassword(passwordEncoder.encode("password123"));
        user.setRole(role);
        user.setCreatedAt(java.time.LocalDateTime.now());
        user.setUpdatedAt(java.time.LocalDateTime.now());
        return userRepository.save(user);
    }
}
