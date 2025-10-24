package com.example.ceddbloads.service;

import com.example.ceddbloads.model.ClusterInfo;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;

import javax.annotation.PostConstruct;
import java.io.File;
import java.io.IOException;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import java.util.stream.Collectors;

@Service
public class HierarchyManagementService {
    private static final int DEFAULT_INTERVAL = 1800;
    private static final DateTimeFormatter ISO = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

    private final ObjectMapper mapper;
    private final NodeService nodeService;
    private final File storeFile = new File("hierarchy-management.json");
    private final ReentrantReadWriteLock lock = new ReentrantReadWriteLock();
    private AutoManagementConfig config;

    public HierarchyManagementService(ObjectMapper mapper, NodeService nodeService) {
        this.mapper = mapper;
        this.nodeService = nodeService;
    }

    @PostConstruct
    public void init() {
        load();
    }

    public AutoManagementConfig getConfig() {
        lock.readLock().lock();
        try {
            return mapper.convertValue(config, AutoManagementConfig.class);
        } finally {
            lock.readLock().unlock();
        }
    }

    public void updateSettings(boolean enabled, int intervalSeconds) {
        lock.writeLock().lock();
        try {
            config.setEnabled(enabled);
            config.setIntervalSeconds(Math.max(60, intervalSeconds));
            config.setUpdatedAt(now());
            saveLocked();
        } finally {
            lock.writeLock().unlock();
        }
    }

    public ClusterPair savePair(ClusterPair pair) {
        lock.writeLock().lock();
        try {
            validatePair(pair);
            List<ClusterPair> pairs = config.getPairs();
            ClusterPair existing = null;
            if (pair.getId() != null) {
                for (ClusterPair p : pairs) {
                    if (Objects.equals(p.getId(), pair.getId())) {
                        existing = p;
                        break;
                    }
                }
            }
            if (existing == null) {
                ClusterPair fresh = new ClusterPair();
                fresh.setId(UUID.randomUUID().toString());
                fresh.setCloudClusterId(pair.getCloudClusterId());
                fresh.setEdgeClusterId(pair.getEdgeClusterId());
                fresh.setNodeMappings(new ArrayList<>(pair.getNodeMappings()));
                fresh.setCreatedAt(now());
                fresh.setUpdatedAt(now());
                pairs.add(fresh);
                config.setUpdatedAt(now());
                saveLocked();
                return mapper.convertValue(fresh, ClusterPair.class);
            } else {
                existing.setCloudClusterId(pair.getCloudClusterId());
                existing.setEdgeClusterId(pair.getEdgeClusterId());
                existing.setNodeMappings(new ArrayList<>(pair.getNodeMappings()));
                existing.setUpdatedAt(now());
                config.setUpdatedAt(now());
                saveLocked();
                return mapper.convertValue(existing, ClusterPair.class);
            }
        } finally {
            lock.writeLock().unlock();
        }
    }

    public void deletePair(String id) {
        lock.writeLock().lock();
        try {
            List<ClusterPair> pairs = config.getPairs();
            boolean removed = pairs.removeIf(p -> Objects.equals(p.getId(), id));
            if (removed) {
                config.setUpdatedAt(now());
                saveLocked();
            }
        } finally {
            lock.writeLock().unlock();
        }
    }

    private void validatePair(ClusterPair pair) {
        if (pair.getCloudClusterId() == null || pair.getEdgeClusterId() == null) {
            throw new IllegalArgumentException("集群信息不完整");
        }
        if (pair.getNodeMappings() == null || pair.getNodeMappings().isEmpty()) {
            throw new IllegalArgumentException("节点映射不能为空");
        }
        List<ClusterInfo> clusters = nodeService.listClusters();
        Map<String, ClusterInfo> clusterMap = clusters.stream()
                .collect(Collectors.toMap(ClusterInfo::getId, c -> c));
        ClusterInfo cloud = clusterMap.get(pair.getCloudClusterId());
        ClusterInfo edge = clusterMap.get(pair.getEdgeClusterId());
        if (cloud == null || edge == null) {
            throw new IllegalArgumentException("集群不存在");
        }
        if (!"cloud".equalsIgnoreCase(cloud.getType()) || !"edge".equalsIgnoreCase(edge.getType())) {
            throw new IllegalArgumentException("请选择一个云集群和一个边集群");
        }
        if (cloud.getNodes().size() != edge.getNodes().size()) {
            throw new IllegalArgumentException("两个集群的节点数量需相同");
        }
        if (pair.getNodeMappings().size() != cloud.getNodes().size()) {
            throw new IllegalArgumentException("节点映射数量与集群节点不匹配");
        }
        Set<String> cloudIds = new HashSet<>();
        Set<String> edgeIds = new HashSet<>();
        for (NodeMapping mapping : pair.getNodeMappings()) {
            if (mapping.getCloudNodeId() == null || mapping.getEdgeNodeId() == null) {
                throw new IllegalArgumentException("节点映射不完整");
            }
            if (!cloudIds.add(mapping.getCloudNodeId())) {
                throw new IllegalArgumentException("云节点映射重复: " + mapping.getCloudNodeId());
            }
            if (!edgeIds.add(mapping.getEdgeNodeId())) {
                throw new IllegalArgumentException("边节点映射重复: " + mapping.getEdgeNodeId());
            }
        }
        Set<String> cloudNodeSet = cloud.getNodes().stream().map(n -> n.getId()).collect(Collectors.toSet());
        Set<String> edgeNodeSet = edge.getNodes().stream().map(n -> n.getId()).collect(Collectors.toSet());
        if (!cloudNodeSet.equals(cloudIds)) {
            throw new IllegalArgumentException("云集群节点映射不完整");
        }
        if (!edgeNodeSet.equals(edgeIds)) {
            throw new IllegalArgumentException("边集群节点映射不完整");
        }
    }

    private void load() {
        lock.writeLock().lock();
        try {
            if (storeFile.exists()) {
                config = mapper.readValue(storeFile, AutoManagementConfig.class);
            } else {
                config = new AutoManagementConfig();
                config.setEnabled(false);
                config.setIntervalSeconds(DEFAULT_INTERVAL);
                config.setPairs(new ArrayList<>());
                config.setUpdatedAt(now());
                saveLocked();
            }
        } catch (IOException e) {
            config = new AutoManagementConfig();
            config.setEnabled(false);
            config.setIntervalSeconds(DEFAULT_INTERVAL);
            config.setPairs(new ArrayList<>());
            config.setUpdatedAt(now());
        } finally {
            lock.writeLock().unlock();
        }
    }

    private void saveLocked() {
        try {
            mapper.writerWithDefaultPrettyPrinter().writeValue(storeFile, config);
        } catch (IOException ignored) {
        }
    }

    private static String now() {
        return ISO.format(Instant.now().atOffset(ZoneOffset.UTC));
    }

    public static class AutoManagementConfig {
        private boolean enabled;
        private int intervalSeconds;
        private String updatedAt;
        private List<ClusterPair> pairs = new ArrayList<>();

        public boolean isEnabled() { return enabled; }
        public void setEnabled(boolean enabled) { this.enabled = enabled; }

        public int getIntervalSeconds() { return intervalSeconds; }
        public void setIntervalSeconds(int intervalSeconds) { this.intervalSeconds = intervalSeconds; }

        public String getUpdatedAt() { return updatedAt; }
        public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }

        public List<ClusterPair> getPairs() { return pairs; }
        public void setPairs(List<ClusterPair> pairs) { this.pairs = pairs; }
    }

    public static class ClusterPair {
        private String id;
        private String cloudClusterId;
        private String edgeClusterId;
        private List<NodeMapping> nodeMappings = new ArrayList<>();
        private String createdAt;
        private String updatedAt;

        public String getId() { return id; }
        public void setId(String id) { this.id = id; }

        public String getCloudClusterId() { return cloudClusterId; }
        public void setCloudClusterId(String cloudClusterId) { this.cloudClusterId = cloudClusterId; }

        public String getEdgeClusterId() { return edgeClusterId; }
        public void setEdgeClusterId(String edgeClusterId) { this.edgeClusterId = edgeClusterId; }

        public List<NodeMapping> getNodeMappings() { return nodeMappings; }
        public void setNodeMappings(List<NodeMapping> nodeMappings) { this.nodeMappings = nodeMappings; }

        public String getCreatedAt() { return createdAt; }
        public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }

        public String getUpdatedAt() { return updatedAt; }
        public void setUpdatedAt(String updatedAt) { this.updatedAt = updatedAt; }
    }

    public static class NodeMapping {
        private String cloudNodeId;
        private String edgeNodeId;

        public NodeMapping() { }

        public NodeMapping(String cloudNodeId, String edgeNodeId) {
            this.cloudNodeId = cloudNodeId;
            this.edgeNodeId = edgeNodeId;
        }

        public String getCloudNodeId() { return cloudNodeId; }
        public void setCloudNodeId(String cloudNodeId) { this.cloudNodeId = cloudNodeId; }

        public String getEdgeNodeId() { return edgeNodeId; }
        public void setEdgeNodeId(String edgeNodeId) { this.edgeNodeId = edgeNodeId; }
    }
}
