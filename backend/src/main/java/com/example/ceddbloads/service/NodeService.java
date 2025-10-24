package com.example.ceddbloads.service;

import com.example.ceddbloads.dto.NodeCreateRequest;
import com.example.ceddbloads.model.ClusterInfo;
import com.example.ceddbloads.model.NodeInfo;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;

import javax.annotation.PostConstruct;
import java.io.File;
import java.io.IOException;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import java.util.stream.Collectors;

@Service
public class NodeService {
    private static final String TYPE_CLOUD = "cloud";
    private static final String TYPE_EDGE = "edge";

    private final ObjectMapper mapper = new ObjectMapper();
    private final ReentrantReadWriteLock lock = new ReentrantReadWriteLock();
    private final File clusterStoreFile = new File("clusters-data.json");
    private final File legacyStoreFile = new File("nodes-data.json");
    private final LinkedHashMap<String, ClusterInfo> clusterStore = new LinkedHashMap<>();

    @PostConstruct
    public void init() {
        load();
    }

    public List<ClusterInfo> listClusters() {
        lock.readLock().lock();
        try {
            return clusterStore.values().stream()
                    .map(this::copyCluster)
                    .collect(Collectors.toList());
        } finally {
            lock.readLock().unlock();
        }
    }

    public List<NodeInfo> list(String type) {
        lock.readLock().lock();
        try {
            String normalizedType = (type == null || type.isEmpty()) ? null : normalizeNodeType(type);
            return clusterStore.values().stream()
                    .flatMap(c -> c.getNodes().stream())
                    .filter(n -> normalizedType == null || Objects.equals(normalizeNodeType(n.getType()), normalizedType))
                    .map(this::copyNode)
                    .collect(Collectors.toList());
        } finally {
            lock.readLock().unlock();
        }
    }

    public ClusterInfo addCluster(String name, String type) {
        lock.writeLock().lock();
        try {
            ClusterInfo cluster = new ClusterInfo();
            cluster.setId(UUID.randomUUID().toString());
            cluster.setName(name);
            cluster.setType(normalizeClusterType(type, TYPE_CLOUD));
            cluster.setNodes(new ArrayList<>());
            clusterStore.put(cluster.getId(), cluster);
            saveLocked();
            return copyCluster(cluster);
        } finally {
            lock.writeLock().unlock();
        }
    }

    public ClusterInfo updateCluster(String id, Map<String, Object> patch) {
        lock.writeLock().lock();
        try {
            ClusterInfo cluster = clusterStore.get(id);
            if (cluster == null) return null;
            if (patch.containsKey("name")) {
                Object v = patch.get("name");
                if (v != null) cluster.setName(String.valueOf(v));
            }
            saveLocked();
            return copyCluster(cluster);
        } finally {
            lock.writeLock().unlock();
        }
    }

    public boolean deleteCluster(String id) {
        lock.writeLock().lock();
        try {
            ClusterInfo removed = clusterStore.remove(id);
            if (removed != null) {
                saveLocked();
                return true;
            }
            return false;
        } finally {
            lock.writeLock().unlock();
        }
    }

    public NodeInfo add(NodeCreateRequest req) {
        return addNode(req);
    }

    public NodeInfo addNode(NodeCreateRequest req) {
        lock.writeLock().lock();
        try {
            ClusterInfo cluster = clusterStore.get(req.getClusterId());
            if (cluster == null) throw new IllegalArgumentException("Cluster not found");
            String clusterType = ensureClusterType(cluster);
            String requestedType = req.getType() == null ? clusterType : normalizeNodeType(req.getType());
            if (!Objects.equals(clusterType, requestedType)) {
                throw new IllegalArgumentException("节点类型必须与集群类型一致");
            }
            NodeInfo node = new NodeInfo();
            node.setId(UUID.randomUUID().toString());
            node.setClusterId(cluster.getId());
            node.setType(clusterType);
            node.setName(req.getName());
            node.setHost(req.getHost());
            node.setPort(req.getPort());
            node.setUsername(req.getUsername());
            node.setPassword(req.getPassword());
            node.setPromUrl(req.getPromUrl());
            cluster.getNodes().add(node);
            saveLocked();
            return copyNode(node);
        } finally {
            lock.writeLock().unlock();
        }
    }

    public boolean delete(String nodeId) {
        lock.writeLock().lock();
        try {
            for (ClusterInfo cluster : clusterStore.values()) {
                Iterator<NodeInfo> it = cluster.getNodes().iterator();
                while (it.hasNext()) {
                    NodeInfo node = it.next();
                    if (Objects.equals(node.getId(), nodeId)) {
                        it.remove();
                        saveLocked();
                        return true;
                    }
                }
            }
            return false;
        } finally {
            lock.writeLock().unlock();
        }
    }

    public NodeInfo update(String id, Map<String, Object> patch) {
        lock.writeLock().lock();
        try {
            NodeInfo node = findNodeInternal(id);
            if (node == null) return null;
            ClusterInfo currentCluster = clusterStore.get(node.getClusterId());

            if (patch.containsKey("clusterId")) {
                String newClusterId = String.valueOf(patch.get("clusterId"));
                if (newClusterId != null && !newClusterId.isEmpty() && !Objects.equals(newClusterId, node.getClusterId())) {
                    ClusterInfo target = clusterStore.get(newClusterId);
                    if (target == null) throw new IllegalArgumentException("目标集群不存在");
                    String targetType = ensureClusterType(target);
                    // Remove from current cluster before moving
                    if (currentCluster != null) {
                        currentCluster.getNodes().removeIf(n -> Objects.equals(n.getId(), id));
                    }
                    node.setClusterId(target.getId());
                    target.getNodes().add(node);
                    currentCluster = target;
                    ensureNodeTypeMatchesCluster(node, currentCluster);
                    if (patch.containsKey("type")) {
                        String requestedType = normalizeNodeType(String.valueOf(patch.get("type")));
                        if (!Objects.equals(requestedType, targetType)) {
                            throw new IllegalArgumentException("节点类型必须与集群类型一致");
                        }
                    }
                }
            }

            if (currentCluster == null) throw new IllegalStateException("节点所属集群不存在");
            ensureNodeTypeMatchesCluster(node, currentCluster);

            if (patch.containsKey("type")) {
                String requestedType = normalizeNodeType(String.valueOf(patch.get("type")));
                String clusterType = ensureClusterType(currentCluster);
                if (!Objects.equals(requestedType, clusterType)) {
                    throw new IllegalArgumentException("节点类型必须与集群类型一致");
                }
            }
            if (patch.containsKey("name")) node.setName(String.valueOf(patch.get("name")));
            if (patch.containsKey("host")) node.setHost(String.valueOf(patch.get("host")));
            if (patch.containsKey("port")) node.setPort(Integer.parseInt(String.valueOf(patch.get("port"))));
            if (patch.containsKey("username")) node.setUsername(String.valueOf(patch.get("username")));
            if (patch.containsKey("password")) node.setPassword(String.valueOf(patch.get("password")));
            if (patch.containsKey("promUrl")) {
                Object v = patch.get("promUrl");
                node.setPromUrl(v == null ? null : String.valueOf(v));
            }

            ensureNodeTypeMatchesCluster(node, currentCluster);
            saveLocked();
            return copyNode(node);
        } finally {
            lock.writeLock().unlock();
        }
    }

    public void reorderClusters(List<String> ids) {
        lock.writeLock().lock();
        try {
            if (ids == null || ids.isEmpty()) return;
            LinkedHashMap<String, ClusterInfo> reordered = new LinkedHashMap<>();
            for (String id : ids) {
                ClusterInfo cluster = clusterStore.get(id);
                if (cluster != null) reordered.put(id, cluster);
            }
            for (Map.Entry<String, ClusterInfo> entry : clusterStore.entrySet()) {
                reordered.putIfAbsent(entry.getKey(), entry.getValue());
            }
            clusterStore.clear();
            clusterStore.putAll(reordered);
            saveLocked();
        } finally {
            lock.writeLock().unlock();
        }
    }

    public void reorderNodes(String clusterId, List<String> nodeIds) {
        lock.writeLock().lock();
        try {
            ClusterInfo cluster = clusterStore.get(clusterId);
            if (cluster == null || nodeIds == null || nodeIds.isEmpty()) return;
            LinkedHashMap<String, NodeInfo> newOrder = new LinkedHashMap<>();
            for (String id : nodeIds) {
                cluster.getNodes().stream()
                        .filter(n -> Objects.equals(n.getId(), id))
                        .findFirst()
                        .ifPresent(n -> newOrder.put(id, n));
            }
            for (NodeInfo node : cluster.getNodes()) {
                newOrder.putIfAbsent(node.getId(), node);
            }
            cluster.setNodes(new ArrayList<>(newOrder.values()));
            saveLocked();
        } finally {
            lock.writeLock().unlock();
        }
    }

    public List<Map<String, Object>> status() {
        lock.readLock().lock();
        try {
            List<Map<String, Object>> out = new ArrayList<>();
            for (ClusterInfo cluster : clusterStore.values()) {
                for (NodeInfo node : cluster.getNodes()) {
                    boolean online = canOpenSession(node.getHost(), node.getPort(), node.getUsername(), node.getPassword());
                    Map<String, Object> map = new HashMap<>();
                    map.put("id", node.getId());
                    map.put("online", online);
                    out.add(map);
                }
            }
            return out;
        } finally {
            lock.readLock().unlock();
        }
    }

    public NodeInfo getById(String id) {
        lock.readLock().lock();
        try {
            NodeInfo node = findNodeInternal(id);
            return node == null ? null : copyNode(node);
        } finally {
            lock.readLock().unlock();
        }
    }

    private NodeInfo findNodeInternal(String id) {
        for (ClusterInfo cluster : clusterStore.values()) {
            for (NodeInfo node : cluster.getNodes()) {
                if (Objects.equals(node.getId(), id)) return node;
            }
        }
        return null;
    }

    private ClusterInfo copyCluster(ClusterInfo cluster) {
        ClusterInfo copy = new ClusterInfo();
        copy.setId(cluster.getId());
        copy.setName(cluster.getName());
        copy.setType(cluster.getType());
        List<NodeInfo> nodes = cluster.getNodes().stream()
                .map(this::copyNode)
                .collect(Collectors.toList());
        copy.setNodes(nodes);
        return copy;
    }

    private NodeInfo copyNode(NodeInfo node) {
        NodeInfo copy = new NodeInfo();
        copy.setId(node.getId());
        copy.setClusterId(node.getClusterId());
        copy.setType(node.getType());
        copy.setName(node.getName());
        copy.setHost(node.getHost());
        copy.setPort(node.getPort());
        copy.setUsername(node.getUsername());
        copy.setPassword(node.getPassword());
        copy.setPromUrl(node.getPromUrl());
        return copy;
    }

    private void load() {
        lock.writeLock().lock();
        try {
            clusterStore.clear();
            boolean shouldSave = false;
            if (clusterStoreFile.exists()) {
                List<ClusterInfo> raw = mapper.readValue(clusterStoreFile, new TypeReference<List<ClusterInfo>>(){});
                LinkedHashMap<String, ClusterInfo> normalized = new LinkedHashMap<>();
                AtomicBoolean changed = new AtomicBoolean(false);
                for (ClusterInfo cluster : raw) {
                    for (ClusterInfo normalizedCluster : expandCluster(cluster, changed)) {
                        normalized.put(normalizedCluster.getId(), normalizedCluster);
                    }
                }
                clusterStore.putAll(normalized);
                shouldSave = changed.get();
            } else if (legacyStoreFile.exists()) {
                List<NodeInfo> nodes = mapper.readValue(legacyStoreFile, new TypeReference<List<NodeInfo>>(){});
                Map<String, List<NodeInfo>> grouped = new LinkedHashMap<>();
                for (NodeInfo node : nodes) {
                    String type = normalizeNodeType(node.getType());
                    node.setType(type);
                    if (node.getId() == null || node.getId().isEmpty()) node.setId(UUID.randomUUID().toString());
                    grouped.computeIfAbsent(type, k -> new ArrayList<>()).add(node);
                }
                int idx = 0;
                for (Map.Entry<String, List<NodeInfo>> entry : grouped.entrySet()) {
                    String type = entry.getKey();
                    ClusterInfo cluster = new ClusterInfo();
                    cluster.setId(UUID.randomUUID().toString());
                    cluster.setName(type.equals(TYPE_EDGE) ? "默认边集群" : "默认云集群");
                    cluster.setType(type);
                    assignClusterId(entry.getValue(), cluster.getId());
                    cluster.setNodes(entry.getValue());
                    clusterStore.put(cluster.getId(), cluster);
                    idx++;
                }
                shouldSave = true;
            }
            if (shouldSave) {
                saveLocked();
            }
        } catch (IOException ignore) {
        } finally {
            lock.writeLock().unlock();
        }
    }

    private List<ClusterInfo> expandCluster(ClusterInfo raw, AtomicBoolean changed) {
        String baseName = raw.getName();
        List<NodeInfo> nodes = raw.getNodes() == null ? new ArrayList<>() : new ArrayList<>(raw.getNodes());

        Map<String, List<NodeInfo>> grouped = new LinkedHashMap<>();
        for (NodeInfo node : nodes) {
            String type = normalizeNodeType(node.getType());
            node.setType(type);
            if (node.getId() == null || node.getId().isEmpty()) node.setId(UUID.randomUUID().toString());
            grouped.computeIfAbsent(type, k -> new ArrayList<>()).add(node);
        }

        List<ClusterInfo> out = new ArrayList<>();
        String declaredType = normalizeClusterType(raw.getType(), null);

        if (grouped.isEmpty()) {
            ClusterInfo cluster = new ClusterInfo();
            String id = raw.getId() != null && !raw.getId().isEmpty() ? raw.getId() : UUID.randomUUID().toString();
            cluster.setId(id);
            cluster.setName(baseName);
            String finalType = declaredType != null ? declaredType : TYPE_CLOUD;
            if (!Objects.equals(declaredType, finalType)) changed.set(true);
            cluster.setType(finalType);
            cluster.setNodes(new ArrayList<>());
            out.add(cluster);
            return out;
        }

        if (grouped.size() == 1) {
            String type = grouped.keySet().iterator().next();
            String id = raw.getId() != null && !raw.getId().isEmpty() ? raw.getId() : UUID.randomUUID().toString();
            ClusterInfo cluster = new ClusterInfo();
            cluster.setId(id);
            cluster.setName(baseName);
            if (declaredType == null || !Objects.equals(declaredType, type)) {
                changed.set(true);
            }
            cluster.setType(type);
            assignClusterId(grouped.get(type), id);
            cluster.setNodes(grouped.get(type));
            out.add(cluster);
            return out;
        }

        changed.set(true);
        int idx = 0;
        for (Map.Entry<String, List<NodeInfo>> entry : grouped.entrySet()) {
            String type = entry.getKey();
            String id = (idx == 0 && raw.getId() != null && !raw.getId().isEmpty())
                    ? raw.getId()
                    : UUID.randomUUID().toString();
            String suffix = type.equals(TYPE_EDGE) ? "（边）" : "（云）";
            String name = (baseName == null || baseName.isBlank()) ? "未命名集群" : baseName;
            if (grouped.size() > 1) name = name + suffix;
            ClusterInfo cluster = new ClusterInfo();
            cluster.setId(id);
            cluster.setName(name);
            cluster.setType(type);
            assignClusterId(entry.getValue(), id);
            cluster.setNodes(entry.getValue());
            out.add(cluster);
            idx++;
        }
        return out;
    }

    private void assignClusterId(List<NodeInfo> nodes, String clusterId) {
        for (NodeInfo node : nodes) {
            node.setClusterId(clusterId);
            node.setType(normalizeNodeType(node.getType()));
        }
    }

    private void saveLocked() {
        try {
            List<ClusterInfo> snapshot = clusterStore.values().stream()
                    .map(this::copyCluster)
                    .collect(Collectors.toList());
            mapper.writerWithDefaultPrettyPrinter().writeValue(clusterStoreFile, snapshot);
        } catch (IOException ignore) {
        }
    }

    private String ensureClusterType(ClusterInfo cluster) {
        if (cluster == null) return TYPE_CLOUD;
        String type = normalizeClusterType(cluster.getType(), TYPE_CLOUD);
        cluster.setType(type);
        return type;
    }

    private void ensureNodeTypeMatchesCluster(NodeInfo node, ClusterInfo cluster) {
        if (node == null || cluster == null) return;
        String clusterType = ensureClusterType(cluster);
        node.setType(clusterType);
    }

    private static String normalizeClusterType(String type, String defaultType) {
        if (type == null || type.isBlank()) return defaultType;
        String normalized = type.trim().toLowerCase(Locale.ROOT);
        if (TYPE_EDGE.equals(normalized)) return TYPE_EDGE;
        if (TYPE_CLOUD.equals(normalized)) return TYPE_CLOUD;
        return defaultType != null ? defaultType : TYPE_CLOUD;
    }

    private static String normalizeNodeType(String type) {
        if (type == null || type.isBlank()) return TYPE_CLOUD;
        String normalized = type.trim().toLowerCase(Locale.ROOT);
        if (TYPE_EDGE.equals(normalized)) return TYPE_EDGE;
        if (TYPE_CLOUD.equals(normalized)) return TYPE_CLOUD;
        return TYPE_CLOUD;
    }

    private static boolean canOpenSession(String host, int port, String user, String pass) {
        org.apache.iotdb.session.Session s = new org.apache.iotdb.session.Session(host, port, user, pass);
        try {
            s.open();
            try { s.close(); } catch (Exception ignore) {}
            return true;
        } catch (Exception e) {
            try { s.close(); } catch (Exception ignore) {}
            return false;
        }
    }
}
