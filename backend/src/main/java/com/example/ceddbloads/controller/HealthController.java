package com.example.ceddbloads.controller;

import com.example.ceddbloads.config.SessionConfig.SessionManager;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/health")
public class HealthController {
    private final SessionManager sessionManager;

    public HealthController(SessionManager sessionManager) {
        this.sessionManager = sessionManager;
    }

    @GetMapping
    public Map<String, Object> health() throws Exception {
        Map<String, Object> m = new HashMap<>();
        sessionManager.withSession(s -> {
            // simple open/close is enough as ping
            return true;
        });
        m.put("status", "UP");
        return m;
    }
}

