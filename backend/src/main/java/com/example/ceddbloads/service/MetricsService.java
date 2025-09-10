package com.example.ceddbloads.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class MetricsService {
    private final RestTemplate restTemplate = new RestTemplate();

    @Value("${metrics.prometheus.url:http://127.0.0.1:9091/metrics}")
    private String metricsUrl;

    public String fetchMetrics(String q, String urlOverride) {
        String target = (urlOverride != null && !urlOverride.isEmpty()) ? urlOverride : metricsUrl;
        ResponseEntity<String> resp = restTemplate.getForEntity(target, String.class);
        String body = resp.getBody() == null ? "" : resp.getBody();
        if (q == null || q.isEmpty()) {
            return body;
        }
        List<String> keys = Arrays.stream(q.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .collect(Collectors.toList());
        StringBuilder sb = new StringBuilder();
        for (String line : body.split("\n")) {
            if (line.startsWith("#")) continue;
            for (String k : keys) {
                if (line.contains(k)) { sb.append(line).append('\n'); break; }
            }
        }
        return sb.toString();
    }
}
