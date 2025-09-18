package com.example.ceddbloads.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;

import javax.annotation.PostConstruct;
import java.io.File;
import java.io.IOException;
import java.util.*;
import java.util.concurrent.locks.ReentrantReadWriteLock;

@Service
public class ResourceCardsService {
    private final ObjectMapper mapper = new ObjectMapper();
    private final ReentrantReadWriteLock lock = new ReentrantReadWriteLock();
    private final File storeFile = new File("resource-cards.json");
    private final Map<String, List<String>> store = new LinkedHashMap<>();

    @PostConstruct
    public void init() { load(); }

    public List<String> getKeys(String nodeId) {
        lock.readLock().lock();
        try {
            return new ArrayList<>(store.getOrDefault(nodeId, Collections.emptyList()));
        } finally { lock.readLock().unlock(); }
    }

    public void setKeys(String nodeId, List<String> keys) {
        if (nodeId == null || nodeId.isEmpty()) return;
        lock.writeLock().lock();
        try {
            store.put(nodeId, keys == null ? Collections.emptyList() : new ArrayList<>(keys));
            save();
        } finally { lock.writeLock().unlock(); }
    }

    private void load() {
        lock.writeLock().lock();
        try {
            if (!storeFile.exists()) return;
            Map<String, List<String>> map = mapper.readValue(storeFile, new TypeReference<Map<String, List<String>>>(){});
            store.clear();
            store.putAll(map);
        } catch (IOException ignore) {
        } finally { lock.writeLock().unlock(); }
    }

    private void save() {
        try {
            mapper.writerWithDefaultPrettyPrinter().writeValue(storeFile, store);
        } catch (IOException ignore) {
        }
    }
}

