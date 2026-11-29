package com.nexcart.category.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.nexcart.category.entity.Category;
import com.nexcart.category.repository.CategoryRepository;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class CategoryControllerTest {

    private static final String CATEGORIES = "/api/categories";
    private static final String CATEGORY_BODY = """
            {"name":"Electronics","description":"Used electronics"}
            """;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private CategoryRepository categoryRepository;

    private String categoryPath;

    @BeforeEach
    void setUp() {
        Category category = categoryRepository.save(new Category("Books", "Used books"));
        categoryPath = CATEGORIES + "/" + category.getId();
    }

    @Test
    void anonymousRequests_requireAuthentication() throws Exception {
        mockMvc.perform(get(CATEGORIES)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(categoryPath)).andExpect(status().isUnauthorized());
        mockMvc.perform(post(CATEGORIES).contentType(MediaType.APPLICATION_JSON).content(CATEGORY_BODY))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put(categoryPath).contentType(MediaType.APPLICATION_JSON).content(CATEGORY_BODY))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete(categoryPath)).andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(roles = "USER")
    void user_canReadCategories() throws Exception {
        mockMvc.perform(get(CATEGORIES)).andExpect(status().isOk());
        mockMvc.perform(get(categoryPath))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Books"));
    }

    @Test
    @WithMockUser(roles = "USER")
    void user_cannotWriteCategories() throws Exception {
        mockMvc.perform(post(CATEGORIES).contentType(MediaType.APPLICATION_JSON).content(CATEGORY_BODY))
                .andExpect(status().isForbidden());
        mockMvc.perform(put(categoryPath).contentType(MediaType.APPLICATION_JSON).content(CATEGORY_BODY))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete(categoryPath)).andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    void admin_canWriteCategories() throws Exception {
        mockMvc.perform(post(CATEGORIES).contentType(MediaType.APPLICATION_JSON).content(CATEGORY_BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Electronics"));
        mockMvc.perform(put(categoryPath).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Textbooks","description":"Used textbooks"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Textbooks"));
        mockMvc.perform(delete(categoryPath)).andExpect(status().isNoContent());
    }
}
