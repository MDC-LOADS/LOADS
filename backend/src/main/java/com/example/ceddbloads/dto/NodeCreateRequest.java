package com.example.ceddbloads.dto;

import javax.validation.constraints.NotBlank;
import javax.validation.constraints.NotNull;

public class NodeCreateRequest {
    @NotBlank
    private String clusterId;
    @NotBlank
    private String type; // cloud | edge
    @NotBlank
    private String name;
    @NotBlank
    private String host;
    @NotNull
    private Integer port;
    @NotBlank
    private String username;
    @NotBlank
    private String password;
    private String promUrl;

    public String getClusterId() { return clusterId; }
    public void setClusterId(String clusterId) { this.clusterId = clusterId; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getHost() { return host; }
    public void setHost(String host) { this.host = host; }
    public Integer getPort() { return port; }
    public void setPort(Integer port) { this.port = port; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }
    public String getPromUrl() { return promUrl; }
    public void setPromUrl(String promUrl) { this.promUrl = promUrl; }
}
