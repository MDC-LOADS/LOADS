package com.example.ceddbloads.service;

import com.example.ceddbloads.config.SessionConfig.IotdbSession;
import com.example.ceddbloads.config.SessionConfig.SessionManager;
import com.example.ceddbloads.util.IotdbDatasetUtil;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class RealtimeService {
    private final SessionManager sessionManager;
    private final SimpMessagingTemplate messagingTemplate;

    private final Map<String, Long> lastTsByDevice = new ConcurrentHashMap<>();

    public RealtimeService(SessionManager sessionManager, SimpMessagingTemplate messagingTemplate) {
        this.sessionManager = sessionManager;
        this.messagingTemplate = messagingTemplate;
    }

    public void watchDevice(String device) {
        lastTsByDevice.putIfAbsent(device, System.currentTimeMillis() - 2000);
    }

    @Scheduled(fixedDelay = 1000)
    public void tick() {
        for (String device : lastTsByDevice.keySet()) {
            try {
                long lastTs = lastTsByDevice.getOrDefault(device, System.currentTimeMillis() - 2000);
                long nextTs = streamDelta(device, lastTs);
                if (nextTs > lastTs) {
                    lastTsByDevice.put(device, nextTs);
                }
            } catch (Exception ignored) {
            }
        }
    }

    private long streamDelta(String device, long sinceTs) throws Exception {
        String sql = String.format("select * from %s where time > %d order by time asc limit 500", device, sinceTs);
        return sessionManager.withSession((IotdbSession s) -> {
            Object ds = s.executeQueryStatement(sql);
            try {
                List<String> columns = IotdbDatasetUtil.getColumnNames(ds);
                List<Map<String, Object>> points = new ArrayList<>();
                long maxTs = sinceTs;
                while (IotdbDatasetUtil.hasNext(ds)) {
                    Object rr = IotdbDatasetUtil.next(ds);
                    Map<String, Object> p = new LinkedHashMap<>();
                    long ts = IotdbDatasetUtil.getTimestamp(rr);
                    p.put("ts", ts);
                    List<?> fields = IotdbDatasetUtil.getFields(rr);
                    for (int i = 0; i < fields.size(); i++) {
                        String c = (i + 1) < columns.size() ? columns.get(i + 1) : ("col" + i);
                        String shortName = c;
                        int idx = c.lastIndexOf('.');
                        if (idx >= 0 && idx + 1 < c.length()) shortName = c.substring(idx + 1);
                        String val = IotdbDatasetUtil.fieldStringValue(fields.get(i));
                        // 同时放入完整列名与测点短名，前端可按短名(t1/t2/t3)读取
                        p.put(shortName, val);
                        p.put(c, val);
                    }
                    points.add(p);
                    maxTs = Math.max(maxTs, ts);
                }
                if (!points.isEmpty()) {
                    messagingTemplate.convertAndSend("/topic/realtime/" + device, points);
                }
                return maxTs;
            } finally {
                IotdbDatasetUtil.closeQuietly(ds);
            }
        });
    }
}
