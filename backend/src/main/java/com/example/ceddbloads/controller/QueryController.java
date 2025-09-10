package com.example.ceddbloads.controller;

import com.example.ceddbloads.dto.SqlQueryRequest;
import com.example.ceddbloads.dto.SqlQueryResponse;
import com.example.ceddbloads.service.QueryService;
import javax.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/query")
public class QueryController {
    private final QueryService queryService;

    public QueryController(QueryService queryService) {
        this.queryService = queryService;
    }

    @PostMapping(value = "/sql", consumes = MediaType.APPLICATION_JSON_VALUE)
    public SqlQueryResponse sql(@Valid @RequestBody SqlQueryRequest req) throws Exception {
        return queryService.executeSql(req.getSql(), req.getTimeoutMs());
    }
}
