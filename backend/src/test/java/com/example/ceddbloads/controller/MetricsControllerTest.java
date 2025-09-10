package com.example.ceddbloads.controller;

import com.example.ceddbloads.service.MetricsService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = MetricsController.class)
class MetricsControllerTest {
    @Autowired
    MockMvc mvc;

    @MockBean
    MetricsService metricsService;

    @Test
    void testMetrics() throws Exception {
        when(metricsService.fetchMetrics(anyString(), anyString())).thenReturn("metric_a 1\nmetric_b 2\n");
        mvc.perform(get("/api/metrics?q=metric_a"))
                .andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.containsString("metric_a")));
    }
}
