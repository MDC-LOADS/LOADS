package com.example.ceddbloads.controller;

import com.example.ceddbloads.service.ResourceCardsService;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/resource-cards")
public class ResourceCardsController {
    private final ResourceCardsService service;

    public ResourceCardsController(ResourceCardsService service) {
        this.service = service;
    }

    @GetMapping
    public Map<String, Object> get(@RequestParam("nodeId") String nodeId) {
        Map<String, Object> m = new HashMap<>();
        m.put("keys", service.getKeys(nodeId));
        return m;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, Object> set(@RequestBody Map<String, Object> body) {
        String nodeId = String.valueOf(body.get("nodeId"));
        @SuppressWarnings("unchecked")
        List<String> keys = (List<String>) body.get("keys");
        service.setKeys(nodeId, keys);
        Map<String, Object> m = new HashMap<>();
        m.put("ok", true);
        return m;
    }
}

