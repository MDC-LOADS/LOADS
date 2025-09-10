package com.example.ceddbloads.config;

import javax.servlet.FilterChain;
import javax.servlet.ServletException;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
public class IotdbHeaderOverrideFilter extends OncePerRequestFilter {
    private final IotdbContext ctx;

    public IotdbHeaderOverrideFilter(IotdbContext ctx) {
        this.ctx = ctx;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain) throws ServletException, IOException {
        IotdbOverride o = new IotdbOverride();
        o.host = header(request, "X-IOTDB-HOST");
        o.username = header(request, "X-IOTDB-USERNAME");
        o.password = header(request, "X-IOTDB-PASSWORD");
        o.port = parseInt(header(request, "X-IOTDB-PORT"));
        o.fetchSize = parseInt(header(request, "X-IOTDB-FETCHSIZE"));
        o.connectionTimeoutMs = parseInt(header(request, "X-IOTDB-TIMEOUT"));
        boolean any = o.host != null || o.username != null || o.password != null || o.port != null || o.fetchSize != null || o.connectionTimeoutMs != null;
        if (any) ctx.setOverride(o);
        try {
            filterChain.doFilter(request, response);
        } finally {
            if (any) ctx.clear();
        }
    }

    private static String header(HttpServletRequest req, String name) {
        String v = req.getHeader(name);
        return v == null || v.isEmpty() ? null : v;
    }
    private static Integer parseInt(String s) {
        try { return s == null ? null : Integer.parseInt(s); }
        catch (Exception e) { return null; }
    }
}
