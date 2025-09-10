package com.example.ceddbloads.service;

import com.example.ceddbloads.dto.NodeCreateRequest;
import com.example.ceddbloads.model.NodeInfo;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;

import javax.annotation.PostConstruct;
import java.io.File;
import java.io.IOException;
import java.util.*;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import java.util.stream.Collectors;

@Service
public class NodeService {
    private final ObjectMapper mapper = new ObjectMapper();
    private final ReentrantReadWriteLock lock = new ReentrantReadWriteLock();
    private final File storeFile = new File("nodes-data.json");
    private final Map<String, NodeInfo> store = new LinkedHashMap<>();

    @PostConstruct
    public void init() {
        load();
    }

    public List<NodeInfo> list(String type) {
        lock.readLock().lock();
        try {
            return store.values().stream()
                    .filter(n -> type == null || type.isEmpty() || type.equalsIgnoreCase(n.getType()))
                    .collect(Collectors.toList());
        } finally {
            lock.readLock().unlock();
        }
    }

    public NodeInfo add(NodeCreateRequest req) {
        NodeInfo n = new NodeInfo();
        n.setId(UUID.randomUUID().toString());
        n.setType(req.getType());
        n.setName(req.getName());
        n.setHost(req.getHost());
        n.setPort(req.getPort());
        n.setUsername(req.getUsername());
        n.setPassword(req.getPassword());
        n.setPromUrl(req.getPromUrl());
        lock.writeLock().lock();
        try {
            store.put(n.getId(), n);
            save();
        } finally {
            lock.writeLock().unlock();
        }
        return n;
    }

    public boolean delete(String id) {
        lock.writeLock().lock();
        try {
            NodeInfo removed = store.remove(id);
            if (removed != null) {
                save();
                return true;
            }
            return false;
        } finally {
            lock.writeLock().unlock();
        }
    }

    public NodeInfo update(String id, Map<String, Object> patch) {
        lock.writeLock().lock();
        try {
            NodeInfo n = store.get(id);
            if (n == null) return null;
            if (patch.containsKey("type")) n.setType(String.valueOf(patch.get("type")));
            if (patch.containsKey("name")) n.setName(String.valueOf(patch.get("name")));
            if (patch.containsKey("host")) n.setHost(String.valueOf(patch.get("host")));
            if (patch.containsKey("port")) n.setPort(Integer.parseInt(String.valueOf(patch.get("port"))));
            if (patch.containsKey("username")) n.setUsername(String.valueOf(patch.get("username")));
            if (patch.containsKey("password")) n.setPassword(String.valueOf(patch.get("password")));
            if (patch.containsKey("promUrl")) n.setPromUrl(patch.get("promUrl") == null ? null : String.valueOf(patch.get("promUrl")));
            save();
            return n;
        } finally {
            lock.writeLock().unlock();
        }
    }

    public void reorder(List<String> ids, Map<String, String> typeChanges) {
        lock.writeLock().lock();
        try {
            if (typeChanges != null) {
                for (Map.Entry<String,String> e : typeChanges.entrySet()) {
                    NodeInfo n = store.get(e.getKey());
                    if (n != null) n.setType(e.getValue());
                }
            }
            LinkedHashMap<String, NodeInfo> newStore = new LinkedHashMap<>();
            for (String id : ids) {
                NodeInfo n = store.get(id);
                if (n != null) newStore.put(id, n);
            }
            // append any missing (safety)
            for (Map.Entry<String, NodeInfo> en : store.entrySet()) {
                if (!newStore.containsKey(en.getKey())) newStore.put(en.getKey(), en.getValue());
            }
            store.clear();
            store.putAll(newStore);
            save();
        } finally {
            lock.writeLock().unlock();
        }
    }

    public List<Map<String, Object>> status() {
        lock.readLock().lock();
        try {
            List<Map<String, Object>> out = new ArrayList<>();
            for (NodeInfo n : store.values()) {
                boolean online = canOpenSession(n.getHost(), n.getPort(), n.getUsername(), n.getPassword());
                Map<String, Object> m = new HashMap<>();
                m.put("id", n.getId());
                m.put("online", online);
                out.add(m);
            }
            return out;
        } finally {
            lock.readLock().unlock();
        }
    }

    public NodeInfo getById(String id) {
        lock.readLock().lock();
        try { return store.get(id); }
        finally { lock.readLock().unlock(); }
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

    private void load() {
        lock.writeLock().lock();
        try {
            if (!storeFile.exists()) return;
            List<NodeInfo> nodes = mapper.readValue(storeFile, new TypeReference<List<NodeInfo>>(){});
            store.clear();
            for (NodeInfo n : nodes) store.put(n.getId(), n);
        } catch (IOException ignore) {
        } finally {
            lock.writeLock().unlock();
        }
    }

    private void save() {
        try {
            mapper.writerWithDefaultPrettyPrinter().writeValue(storeFile, new ArrayList<>(store.values()));
        } catch (IOException ignore) {
        }
    }
}
