package com.example.ceddbloads.service;

import com.example.ceddbloads.config.SessionConfig.IotdbSession;
import com.example.ceddbloads.config.SessionConfig.SessionManager;
import com.example.ceddbloads.dto.SqlQueryResponse;
import com.example.ceddbloads.util.IotdbDatasetUtil;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
public class QueryService {
    private final SessionManager sessionManager;

    public QueryService(SessionManager sessionManager) {
        this.sessionManager = sessionManager;
    }

    public SqlQueryResponse executeSql(String sql, Long timeoutMs) throws Exception {
        long start = System.currentTimeMillis();
        return sessionManager.withSession((IotdbSession s) -> {
            if (timeoutMs != null && timeoutMs > 0) {
                s.setQueryTimeout(timeoutMs);
            }
            Object ds = s.executeQueryStatement(sql);
            try {
                List<String> columns = IotdbDatasetUtil.getColumnNames(ds);
                List<String> types = IotdbDatasetUtil.getColumnTypes(ds);

                List<List<String>> rows = new ArrayList<>();
                long cnt = 0;
                while (IotdbDatasetUtil.hasNext(ds)) {
                    Object rr = IotdbDatasetUtil.next(ds);
                    List<String> row = new ArrayList<>();
                    row.add(String.valueOf(IotdbDatasetUtil.getTimestamp(rr)));
                    for (Object f : IotdbDatasetUtil.getFields(rr)) {
                        row.add(IotdbDatasetUtil.fieldStringValue(f));
                    }
                    rows.add(row);
                    cnt++;
                }
                SqlQueryResponse resp = new SqlQueryResponse();
                resp.setColumns(columns);
                resp.setTypes(types);
                resp.setRows(rows);
                resp.setRowCount(cnt);
                resp.setElapsedMs(System.currentTimeMillis() - start);
                return resp;
            } finally {
                IotdbDatasetUtil.closeQuietly(ds);
            }
        });
    }
}
