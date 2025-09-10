package com.example.ceddbloads.config;

import com.example.ceddbloads.config.SessionConfig.IotdbSession;
import com.example.ceddbloads.config.SessionConfig.SessionManager;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.assertTrue;

class SessionManagerTest {
    static class FakeSession implements IotdbSession {
        final AtomicBoolean opened = new AtomicBoolean(false);
        @Override public void open() { opened.set(true); }
        @Override public void close() throws IOException { opened.set(false); }
        @Override public void setFetchSize(int fetchSize) {}
        @Override public void setQueryTimeout(long timeoutMs) {}
        @Override public Object executeQueryStatement(String sql) { return null; }
        @Override public void executeNonQueryStatement(String sql) {}
        @Override public void insertRecord(String device, long time, java.util.List<String> measurements, java.util.List<String> values) {}
    }

    @Test
    void withSessionOpensAndCloses() throws Exception {
        FakeSession s = new FakeSession();
        SessionManager sm = new SessionManager(() -> s);
        Boolean result = sm.withSession(sess -> sess != null);
        assertTrue(result);
        assertTrue(!s.opened.get());
    }
}
