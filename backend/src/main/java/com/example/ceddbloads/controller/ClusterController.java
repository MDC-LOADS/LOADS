package com.example.ceddbloads.controller;

import com.example.ceddbloads.dto.ClusterCreateRequest;
import com.example.ceddbloads.dto.NodeCreateRequest;
import com.example.ceddbloads.model.ClusterInfo;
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
@RequestMapping("/api/clusters")
public class ClusterController {
    private final NodeService nodeService;

    public ClusterController(NodeService nodeService) {
        this.nodeService = nodeService;
    }

    @GetMapping
    public Map<String, Object> list() {
        Map<String, Object> res = new HashMap<>();
        res.put("clusters", nodeService.listClusters());
        return res;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ClusterInfo add(@Valid @RequestBody ClusterCreateRequest req) {
        return nodeService.addCluster(req.getName(), req.getType());
    }

    @PutMapping(path = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> update(@PathVariable("id") String id,
                                    @RequestBody Map<String, Object> patch) {
        ClusterInfo updated = nodeService.updateCluster(id, patch == null ? Map.of() : patch);
        if (updated == null) {
            Map<String, Object> body = new HashMap<>();
            body.put("ok", false);
            body.put("message", "Cluster not found");
            return ResponseEntity.status(404).body(body);
        }
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable("id") String id) {
        boolean ok = nodeService.deleteCluster(id);
        Map<String, Object> body = new HashMap<>();
        body.put("ok", ok);
        if (!ok) {
            body.put("message", "Cluster not found");
            return ResponseEntity.status(404).body(body);
        }
        return ResponseEntity.ok(body);
    }

    @PostMapping(path = "/reorder", consumes = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, Object> reorder(@RequestBody List<String> ids) {
        nodeService.reorderClusters(ids);
        Map<String, Object> body = new HashMap<>();
        body.put("ok", true);
        return body;
    }

    @PostMapping(path = "/{clusterId}/nodes", consumes = MediaType.APPLICATION_JSON_VALUE)
    public NodeInfo addNode(@PathVariable("clusterId") String clusterId,
                            @Valid @RequestBody NodeCreateRequest req) {
        req.setClusterId(clusterId);
        return nodeService.addNode(req);
    }

    @PutMapping(path = "/{clusterId}/nodes/{nodeId}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> updateNode(@PathVariable("clusterId") String clusterId,
                                        @PathVariable("nodeId") String nodeId,
                                        @RequestBody Map<String, Object> patch) {
        Map<String, Object> data = patch == null ? new HashMap<>() : new HashMap<>(patch);
        data.put("clusterId", clusterId);
        NodeInfo updated = nodeService.update(nodeId, data);
        if (updated == null) {
            Map<String, Object> body = new HashMap<>();
            body.put("ok", false);
            body.put("message", "Node not found");
            return ResponseEntity.status(404).body(body);
        }
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping(path = "/{clusterId}/nodes/{nodeId}")
    public ResponseEntity<?> deleteNode(@PathVariable("clusterId") String clusterId,
                                        @PathVariable("nodeId") String nodeId) {
        boolean ok = nodeService.delete(nodeId);
        Map<String, Object> body = new HashMap<>();
        body.put("ok", ok);
        if (!ok) {
            body.put("message", "Node not found");
            return ResponseEntity.status(404).body(body);
        }
        return ResponseEntity.ok(body);
    }

    @PostMapping(path = "/{clusterId}/nodes/reorder", consumes = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, Object> reorderNodes(@PathVariable("clusterId") String clusterId,
                                            @RequestBody List<String> ids) {
        nodeService.reorderNodes(clusterId, ids);
        Map<String, Object> body = new HashMap<>();
        body.put("ok", true);
        return body;
    }
}
