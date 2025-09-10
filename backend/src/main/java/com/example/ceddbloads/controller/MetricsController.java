package com.example.ceddbloads.controller;

import com.example.ceddbloads.service.MetricsService;
import com.example.ceddbloads.service.NodeService;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/metrics")
public class MetricsController {
    private final MetricsService metricsService;
    private final NodeService nodeService;

    public MetricsController(MetricsService metricsService, NodeService nodeService) {
        this.metricsService = metricsService;
        this.nodeService = nodeService;
    }

    @GetMapping(produces = MediaType.TEXT_PLAIN_VALUE)
    public org.springframework.http.ResponseEntity<String> metrics(@RequestParam(name = "q", required = false) String q,
                          @RequestParam(name = "range", required = false) String range,
                          @RequestParam(name = "url", required = false) String urlParam,
                          @RequestParam(name = "nodeId", required = false) String nodeId,
                          @RequestHeader(name = "X-PROM-URL", required = false) String urlHeader) {
        String url = urlHeader != null && !urlHeader.isEmpty() ? urlHeader : urlParam;
        if ((url == null || url.isEmpty()) && nodeId != null && !nodeId.isEmpty()) {
            var node = nodeService.getById(nodeId);
            if (node != null && node.getPromUrl() != null && !node.getPromUrl().isEmpty()) {
                url = node.getPromUrl();
            }
        }
        try {
            String body = metricsService.fetchMetrics(q, url);
            return org.springframework.http.ResponseEntity.ok(body);
        } catch (Exception e) {
            String msg = "# metrics fetch error: " + (e.getMessage() == null ? "unknown" : e.getMessage());
            return org.springframework.http.ResponseEntity.status(502)
                    .contentType(MediaType.TEXT_PLAIN)
                    .body(msg);
        }
    }
}
