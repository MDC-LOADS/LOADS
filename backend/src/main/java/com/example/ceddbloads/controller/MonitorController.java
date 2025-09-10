package com.example.ceddbloads.controller;

import com.example.ceddbloads.model.Monitor;
import com.example.ceddbloads.service.MonitorService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/monitors")
public class MonitorController {
    private final MonitorService service;

    public MonitorController(MonitorService service) { this.service = service; }

    @GetMapping
    public Map<String, Object> list(@RequestParam("nodeId") String nodeId) {
        Map<String, Object> m = new HashMap<>();
        m.put("items", service.listByNode(nodeId));
        return m;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public Monitor add(@RequestBody Monitor monitor) {
        return service.add(monitor);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable String id) {
        boolean ok = service.delete(id);
        Map<String, Object> m = new HashMap<>();
        m.put("ok", ok);
        return ok ? ResponseEntity.ok(m) : ResponseEntity.status(404).body(m);
    }

    @PostMapping("/reorder")
    public Map<String, Object> reorder(@RequestParam("nodeId") String nodeId, @RequestBody List<String> ids) {
        service.reorder(nodeId, ids);
        Map<String, Object> m = new HashMap<>();
        m.put("ok", true);
        return m;
    }
}

