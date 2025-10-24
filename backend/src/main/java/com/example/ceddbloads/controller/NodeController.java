package com.example.ceddbloads.controller;

import com.example.ceddbloads.dto.NodeCreateRequest;
import com.example.ceddbloads.model.NodeInfo;
import com.example.ceddbloads.service.NodeService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import javax.validation.Valid;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/nodes")
public class NodeController {
    private final NodeService nodeService;

    public NodeController(NodeService nodeService) { this.nodeService = nodeService; }

    @GetMapping
    public Map<String, Object> list(@RequestParam(value = "type", required = false) String type) {
        List<NodeInfo> nodes = nodeService.list(type);
        Map<String, Object> m = new HashMap<>();
        m.put("nodes", nodes);
        return m;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public NodeInfo add(@Valid @RequestBody NodeCreateRequest req) {
        return nodeService.add(req);
    }

    @PutMapping(path = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> update(@PathVariable("id") String id, @RequestBody Map<String, Object> patch) {
        try {
            NodeInfo n = nodeService.update(id, patch);
            if (n == null) {
                Map<String, Object> m = new HashMap<>();
                m.put("ok", false);
                m.put("message", "Node not found");
                return ResponseEntity.status(404).body(m);
            }
            return ResponseEntity.ok(n);
        } catch (Exception e) {
            Map<String, Object> m = new HashMap<>();
            m.put("ok", false);
            m.put("message", e.getMessage());
            return ResponseEntity.status(500).body(m);
        }
    }

    @PostMapping(path = "/reorder", consumes = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, Object> reorder(@RequestBody Map<String, Object> body) {
        String clusterId = body.get("clusterId") == null ? null : String.valueOf(body.get("clusterId"));
        @SuppressWarnings("unchecked") List<String> ids = (List<String>) body.getOrDefault("ids", List.of());
        if (clusterId != null && !clusterId.isEmpty()) {
            nodeService.reorderNodes(clusterId, ids);
        }
        Map<String, Object> m = new HashMap<>();
        m.put("ok", true);
        return m;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        Map<String, Object> m = new HashMap<>();
        m.put("statuses", nodeService.status());
        return m;
    }

    @DeleteMapping(path = "/{id}")
    public ResponseEntity<?> delete(@PathVariable("id") String id) {
        try {
            boolean ok = nodeService.delete(id);
            Map<String, Object> m = new HashMap<>();
            m.put("ok", ok);
            if (ok) return ResponseEntity.ok(m);
            m.put("message", "Node not found");
            return ResponseEntity.status(404).body(m);
        } catch (Exception e) {
            Map<String, Object> m = new HashMap<>();
            m.put("ok", false);
            m.put("message", e.getMessage());
            return ResponseEntity.status(500).body(m);
        }
    }
}
