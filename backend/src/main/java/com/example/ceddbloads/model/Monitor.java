package com.example.ceddbloads.model;

public class Monitor {
    private String id;
    private String nodeId;
    private String name;
    private String type; // realtime | fixed
    private String device; // e.g. root.demo.dev1
    private String measurement; // e.g. t1
    private Integer rangeMinutes; // for realtime window
    private Long startMs; // for fixed
    private Long endMs;   // for fixed
    private long createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getNodeId() { return nodeId; }
    public void setNodeId(String nodeId) { this.nodeId = nodeId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getDevice() { return device; }
    public void setDevice(String device) { this.device = device; }
    public String getMeasurement() { return measurement; }
    public void setMeasurement(String measurement) { this.measurement = measurement; }
    public Integer getRangeMinutes() { return rangeMinutes; }
    public void setRangeMinutes(Integer rangeMinutes) { this.rangeMinutes = rangeMinutes; }
    public Long getStartMs() { return startMs; }
    public void setStartMs(Long startMs) { this.startMs = startMs; }
    public Long getEndMs() { return endMs; }
    public void setEndMs(Long endMs) { this.endMs = endMs; }
    public long getCreatedAt() { return createdAt; }
    public void setCreatedAt(long createdAt) { this.createdAt = createdAt; }
}

