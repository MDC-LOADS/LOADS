package com.example.ceddbloads.service;

import com.example.ceddbloads.config.SessionConfig.IotdbSession;
import com.example.ceddbloads.config.SessionConfig.SessionManager;
import com.example.ceddbloads.dto.WriteRecordsRequest;
import org.springframework.stereotype.Service;

@Service
public class WriteService {
    private final SessionManager sessionManager;

    public WriteService(SessionManager sessionManager) {
        this.sessionManager = sessionManager;
    }

    public int write(WriteRecordsRequest request) throws Exception {
        return sessionManager.withSession((IotdbSession s) -> {
            int ok = 0;
            for (WriteRecordsRequest.Record r : request.getRecords()) {
                s.insertRecord(r.getDevice(), r.getTimestamp(), r.getMeasurements(), r.getValues());
                ok++;
            }
            return ok;
        });
    }
}

