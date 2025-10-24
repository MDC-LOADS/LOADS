package com.example.ceddbloads.model;

public class NodeInfo {
    private String id;
    private String type; // cloud | edge
    private String name;
    private String host;
    private int port;
    private String username;
    private String password;
    private String promUrl; // optional Prometheus metrics endpoint
    private String clusterId;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getHost() { return host; }
    public void setHost(String host) { this.host = host; }
    public int getPort() { return port; }
    public void setPort(int port) { this.port = port; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }
    public String getPromUrl() { return promUrl; }
    public void setPromUrl(String promUrl) { this.promUrl = promUrl; }
    public String getClusterId() { return clusterId; }
    public void setClusterId(String clusterId) { this.clusterId = clusterId; }
}
