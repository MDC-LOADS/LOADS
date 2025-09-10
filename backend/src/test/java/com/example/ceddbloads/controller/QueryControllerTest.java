package com.example.ceddbloads.controller;

import com.example.ceddbloads.dto.SqlQueryResponse;
import com.example.ceddbloads.service.QueryService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Arrays;
import java.util.Collections;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = QueryController.class)
class QueryControllerTest {
    @Autowired
    MockMvc mvc;

    @MockBean
    QueryService queryService;

    @Test
    void testSqlEndpoint() throws Exception {
        SqlQueryResponse resp = new SqlQueryResponse();
        resp.setColumns(Arrays.asList("Time","root.demo.dev1.t1"));
        resp.setTypes(Arrays.asList("TIMESTAMP","FLOAT"));
        resp.setRows(Collections.singletonList(Arrays.asList("1","2.0")));
        resp.setElapsedMs(12);
        resp.setRowCount(1);

        when(queryService.executeSql(any(), any())).thenReturn(resp);

        mvc.perform(post("/api/query/sql").contentType(MediaType.APPLICATION_JSON)
                .content("{\"sql\":\"select 1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.columns[0]").value("Time"))
                .andExpect(jsonPath("$.rows[0][1]").value("2.0"));
    }
}

