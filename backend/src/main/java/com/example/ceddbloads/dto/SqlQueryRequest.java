package com.example.ceddbloads.dto;

import javax.validation.constraints.NotBlank;

public class SqlQueryRequest {
    @NotBlank
    private String sql;
    private Long timeoutMs;

    public String getSql() { return sql; }
    public void setSql(String sql) { this.sql = sql; }
    public Long getTimeoutMs() { return timeoutMs; }
    public void setTimeoutMs(Long timeoutMs) { this.timeoutMs = timeoutMs; }
}
