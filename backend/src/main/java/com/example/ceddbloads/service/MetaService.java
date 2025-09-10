package com.example.ceddbloads.service;

import com.example.ceddbloads.config.SessionConfig.IotdbSession;
import com.example.ceddbloads.config.SessionConfig.SessionManager;
import com.example.ceddbloads.util.IotdbDatasetUtil;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Service
public class MetaService {
    private final SessionManager sessionManager;

    public MetaService(SessionManager sessionManager) {
        this.sessionManager = sessionManager;
    }

    public List<String> listDevices(String keyword, int page, int size) throws Exception {
        String sql = "SHOW DEVICES";
        return sessionManager.withSession((IotdbSession s) -> {
            Object ds = s.executeQueryStatement(sql);
            try {
                List<String> all = new ArrayList<>();
                while (IotdbDatasetUtil.hasNext(ds)) {
                    Object rr = IotdbDatasetUtil.next(ds);
                    String device = IotdbDatasetUtil.fieldStringValue(IotdbDatasetUtil.getFields(rr).get(0));
                    if (keyword == null || keyword.isEmpty() || device.toLowerCase(Locale.ROOT).contains(keyword.toLowerCase(Locale.ROOT))) {
                        all.add(device);
                    }
                }
                int from = Math.max(0, Math.min(page * size, all.size()));
                int to = Math.max(from, Math.min(from + size, all.size()));
                return all.subList(from, to);
            } finally {
                IotdbDatasetUtil.closeQuietly(ds);
            }
        });
    }
}
