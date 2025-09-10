package com.example.ceddbloads.controller;

import com.example.ceddbloads.dto.WriteRecordsRequest;
import com.example.ceddbloads.service.WriteService;
import javax.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/write")
public class WriteController {
    private final WriteService writeService;

    public WriteController(WriteService writeService) {
        this.writeService = writeService;
    }

    @PostMapping(value = "/records", consumes = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, Object> write(@Valid @RequestBody WriteRecordsRequest req) throws Exception {
        int written = writeService.write(req);
        Map<String, Object> m = new HashMap<>();
        m.put("written", written);
        return m;
    }
}
