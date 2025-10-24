package com.example.ceddbloads.model;

import java.util.ArrayList;
import java.util.List;

public class ClusterInfo {
    private String id;
    private String name;
    private String type; // cloud | edge
    private List<NodeInfo> nodes = new ArrayList<>();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }

    public List<NodeInfo> getNodes() { return nodes; }
    public void setNodes(List<NodeInfo> nodes) { this.nodes = nodes == null ? new ArrayList<>() : nodes; }
}
