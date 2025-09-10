package com.example.ceddbloads.service;

import com.example.ceddbloads.model.Monitor;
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
public class MonitorService {
    private final ObjectMapper mapper = new ObjectMapper();
    private final ReentrantReadWriteLock lock = new ReentrantReadWriteLock();
    private final File storeFile = new File("monitors-data.json");
    private final Map<String, Monitor> store = new LinkedHashMap<>();

    @PostConstruct
    public void init() { load(); }

    public List<Monitor> listByNode(String nodeId) {
        lock.readLock().lock();
        try {
            return store.values().stream()
                    .filter(m -> Objects.equals(m.getNodeId(), nodeId))
                    .sorted(Comparator.comparingLong(Monitor::getCreatedAt))
                    .collect(Collectors.toList());
        } finally { lock.readLock().unlock(); }
    }

    public Monitor add(Monitor m) {
        lock.writeLock().lock();
        try {
            m.setId(UUID.randomUUID().toString());
            m.setCreatedAt(System.currentTimeMillis());
            store.put(m.getId(), m);
            save();
            return m;
        } finally { lock.writeLock().unlock(); }
    }

    public boolean delete(String id) {
        lock.writeLock().lock();
        try {
            Monitor old = store.remove(id);
            if (old != null) save();
            return old != null;
        } finally { lock.writeLock().unlock(); }
    }

    public void reorder(String nodeId, List<String> ids) {
        lock.writeLock().lock();
        try {
            // Re-create order by bumping createdAt as order index for that node
            long base = System.currentTimeMillis();
            for (int i = 0; i < ids.size(); i++) {
                Monitor m = store.get(ids.get(i));
                if (m != null && Objects.equals(m.getNodeId(), nodeId)) {
                    m.setCreatedAt(base + i);
                }
            }
            save();
        } finally { lock.writeLock().unlock(); }
    }

    private void load() {
        lock.writeLock().lock();
        try {
            if (!storeFile.exists()) return;
            List<Monitor> list = mapper.readValue(storeFile, new TypeReference<List<Monitor>>(){});
            store.clear();
            for (Monitor m : list) store.put(m.getId(), m);
        } catch (IOException ignore) {
        } finally { lock.writeLock().unlock(); }
    }

    private void save() {
        try {
            mapper.writerWithDefaultPrettyPrinter().writeValue(storeFile, new ArrayList<>(store.values()));
        } catch (IOException ignore) {
        }
    }
}

