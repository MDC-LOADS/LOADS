package com.example.ceddbloads.controller;

import com.example.ceddbloads.model.ClusterInfo;
import com.example.ceddbloads.service.HierarchyManagementService;
import com.example.ceddbloads.service.NodeService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/hierarchy")
public class HierarchyController {
    private final Map<String, Object> summary;
    private final NodeService nodeService;
    private final HierarchyManagementService managementService;

    public HierarchyController(ObjectMapper mapper, NodeService nodeService,
                               HierarchyManagementService managementService) throws IOException {
        this.nodeService = nodeService;
        this.managementService = managementService;
        try (InputStream in = new ClassPathResource("hierarchy/hotspot-summary.json").getInputStream()) {
            this.summary = mapper.readValue(in, new TypeReference<>() {});
        }
    }

    @GetMapping("/templates")
    public ResponseEntity<Map<String, Object>> templates() {
        return ResponseEntity.ok(summary);
    }

    @GetMapping("/cluster-hotspots")
    @SuppressWarnings("unchecked")
    public ResponseEntity<Map<String, Object>> clusterHotspots() {
        List<ClusterInfo> clusters = nodeService.listClusters();
        List<Map<String, Object>> templates = (List<Map<String, Object>>) summary.getOrDefault("templates", List.of());
        if (clusters.isEmpty()) {
            Map<String, Object> payload = new HashMap<>();
            payload.put("generatedAt", summary.get("generatedAt"));
            payload.put("clusters", List.of());
            return ResponseEntity.ok(payload);
        }

        // sort templates by totalQueries desc
        templates.sort((a, b) -> {
            int ta = ((Number) a.getOrDefault("totalQueries", 0)).intValue();
            int tb = ((Number) b.getOrDefault("totalQueries", 0)).intValue();
            return Integer.compare(tb, ta);
        });

        List<Map<String, Object>> clusterList = new ArrayList<>();
        for (ClusterInfo cluster : clusters) {
            if (!"edge".equalsIgnoreCase(cluster.getType())) continue;
            Map<String, Object> item = new HashMap<>();
            item.put("clusterId", cluster.getId());
            item.put("clusterName", cluster.getName());
            item.put("clusterType", cluster.getType());
            item.put("hotspots", new ArrayList<Map<String, Object>>());
            clusterList.add(item);
        }

        int clusterCount = clusterList.size();
        if (clusterList.isEmpty()) {
            Map<String, Object> payload = new HashMap<>();
            payload.put("generatedAt", summary.get("generatedAt"));
            payload.put("clusters", List.of());
            return ResponseEntity.ok(payload);
        }

        final long minTimestamp = Instant.parse("2025-01-01T00:00:00Z").toEpochMilli();

        for (int i = 0; i < templates.size(); i++) {
            Map<String, Object> tmpl = templates.get(i);
            Map<String, Object> clusterEntry = clusterList.get(i % clusterCount);

            List<Map<String, Object>> templateHotspots = (List<Map<String, Object>>) tmpl.getOrDefault("hotspots", List.of());
            if (templateHotspots.isEmpty()) continue;

            List<Map<String, Object>> assignedList = (List<Map<String, Object>>) clusterEntry.get("hotspots");
            int limit = Math.min(3, templateHotspots.size());
            for (int j = 0; j < limit; j++) {
                Map<String, Object> hotspot = new HashMap<>(templateHotspots.get(j));
                hotspot.put("templateId", tmpl.get("templateId"));
                hotspot.put("nodeId", tmpl.get("sensorId"));
                hotspot.remove("sensorId");
                hotspot.put("queryExample", tmpl.get("queryExample"));
                assignedList.add(hotspot);
            }
        }

        // Sort hotspots within each cluster by count desc and limit size
        Map<String, String> nodeNameMap = clusters.stream()
                .flatMap(c -> c.getNodes().stream())
                .collect(Collectors.toMap(n -> n.getId(), n -> n.getName(), (a, b) -> a));
        for (Map<String, Object> cluster : clusterList) {
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> hs = (List<Map<String, Object>>) cluster.get("hotspots");
            for (Map<String, Object> hotspot : hs) {
                Object startObj = hotspot.get("start");
                Object endObj = hotspot.get("end");
                boolean timeOk = isRecent(startObj, minTimestamp) || isRecent(endObj, minTimestamp);
                if (!timeOk) {
                    hotspot.put("start", "N/A");
                    hotspot.put("end", "N/A");
                }
                Object nodeId = hotspot.get("nodeId");
                if (nodeId != null && nodeNameMap.containsKey(nodeId.toString())) {
                    hotspot.put("nodeName", nodeNameMap.get(nodeId.toString()));
                }
            }
            hs.sort(Comparator.comparingInt(a -> -((Number) a.getOrDefault("count", 0)).intValue()));
            if (hs.size() > 8) {
                cluster.put("hotspots", new ArrayList<>(hs.subList(0, 8)));
            }
        }

        Map<String, Object> payload = new HashMap<>();
        payload.put("generatedAt", summary.get("generatedAt"));
        payload.put("clusters", clusterList);
        return ResponseEntity.ok(payload);
    }

    private boolean isRecent(Object value, long minTimestamp) {
        if (value == null) return false;
        try {
            Instant t = Instant.parse(value.toString().replace(" ", "T"));
            return t.toEpochMilli() >= minTimestamp;
        } catch (Exception e) {
            try {
                // Fallback parsing plain strings like "2025-01-01"
                Instant t = Instant.parse(value.toString() + "T00:00:00Z");
                return t.toEpochMilli() >= minTimestamp;
            } catch (Exception ex) {
                return false;
            }
        }
    }

    @GetMapping("/management")
    public ResponseEntity<Map<String, Object>> management() {
        return ResponseEntity.ok(buildManagementPayload());
    }

    @PutMapping("/management")
    public ResponseEntity<Map<String, Object>> updateManagement(@RequestBody ManagementRequest request) {
        managementService.updateSettings(request.isEnabled(), request.getIntervalSeconds());
        return ResponseEntity.ok(buildManagementPayload());
    }

    @PostMapping("/management/pairs")
    public ResponseEntity<Map<String, Object>> savePair(@RequestBody PairRequest request) {
        HierarchyManagementService.ClusterPair pair = new HierarchyManagementService.ClusterPair();
        pair.setId(request.getId());
        pair.setCloudClusterId(request.getCloudClusterId());
        pair.setEdgeClusterId(request.getEdgeClusterId());
        List<HierarchyManagementService.NodeMapping> mappings = request.getNodeMappings().stream()
                .map(m -> new HierarchyManagementService.NodeMapping(m.getCloudNodeId(), m.getEdgeNodeId()))
                .collect(Collectors.toList());
        pair.setNodeMappings(mappings);
        managementService.savePair(pair);
        return ResponseEntity.ok(buildManagementPayload());
    }

    @DeleteMapping("/management/pairs/{id}")
    public ResponseEntity<Map<String, Object>> deletePair(@PathVariable("id") String id) {
        managementService.deletePair(id);
        return ResponseEntity.ok(buildManagementPayload());
    }

    private Map<String, Object> buildManagementPayload() {
        HierarchyManagementService.AutoManagementConfig config = managementService.getConfig();
        List<ClusterInfo> clusters = nodeService.listClusters();
        Map<String, ClusterInfo> clusterMap = clusters.stream()
                .collect(Collectors.toMap(ClusterInfo::getId, c -> c));
        Map<String, String> nodeNameMap = clusters.stream()
                .flatMap(c -> c.getNodes().stream())
                .collect(Collectors.toMap(n -> n.getId(), n -> n.getName(), (a, b) -> a));

        List<Map<String, Object>> views = config.getPairs().stream().map(pair -> {
            ClusterInfo cloud = clusterMap.get(pair.getCloudClusterId());
            ClusterInfo edge = clusterMap.get(pair.getEdgeClusterId());
            Map<String, Object> v = new HashMap<>();
            v.put("id", pair.getId());
            v.put("cloudClusterId", pair.getCloudClusterId());
            v.put("cloudClusterName", cloud != null ? cloud.getName() : null);
            v.put("edgeClusterId", pair.getEdgeClusterId());
            v.put("edgeClusterName", edge != null ? edge.getName() : null);
            v.put("createdAt", pair.getCreatedAt());
            v.put("updatedAt", pair.getUpdatedAt());
            List<Map<String, Object>> mappings = pair.getNodeMappings().stream().map(m -> {
                Map<String, Object> mm = new HashMap<>();
                mm.put("cloudNodeId", m.getCloudNodeId());
                mm.put("cloudNodeName", nodeNameMap.getOrDefault(m.getCloudNodeId(), m.getCloudNodeId()));
                mm.put("edgeNodeId", m.getEdgeNodeId());
                mm.put("edgeNodeName", nodeNameMap.getOrDefault(m.getEdgeNodeId(), m.getEdgeNodeId()));
                return mm;
            }).collect(Collectors.toList());
            v.put("mappings", mappings);
            return v;
        }).collect(Collectors.toList());

        Map<String, Object> payload = new HashMap<>();
        payload.put("enabled", config.isEnabled());
        payload.put("intervalSeconds", config.getIntervalSeconds());
        payload.put("updatedAt", config.getUpdatedAt());
        payload.put("pairs", views);
        return payload;
    }

    public static class ManagementRequest {
        private boolean enabled;
        private int intervalSeconds;

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean enabled) { this.enabled = enabled; }
        public int getIntervalSeconds() { return intervalSeconds; }
        public void setIntervalSeconds(int intervalSeconds) { this.intervalSeconds = intervalSeconds; }
    }

    public static class PairRequest {
        private String id;
        private String cloudClusterId;
        private String edgeClusterId;
        private List<NodeMappingRequest> nodeMappings = new ArrayList<>();

        public String getId() { return id; }
        public void setId(String id) { this.id = id; }
        public String getCloudClusterId() { return cloudClusterId; }
        public void setCloudClusterId(String cloudClusterId) { this.cloudClusterId = cloudClusterId; }
        public String getEdgeClusterId() { return edgeClusterId; }
        public void setEdgeClusterId(String edgeClusterId) { this.edgeClusterId = edgeClusterId; }
        public List<NodeMappingRequest> getNodeMappings() { return nodeMappings; }
        public void setNodeMappings(List<NodeMappingRequest> nodeMappings) { this.nodeMappings = nodeMappings; }
    }

    public static class NodeMappingRequest {
        private String cloudNodeId;
        private String edgeNodeId;

        public String getCloudNodeId() { return cloudNodeId; }
        public void setCloudNodeId(String cloudNodeId) { this.cloudNodeId = cloudNodeId; }
        public String getEdgeNodeId() { return edgeNodeId; }
        public void setEdgeNodeId(String edgeNodeId) { this.edgeNodeId = edgeNodeId; }
    }
}
