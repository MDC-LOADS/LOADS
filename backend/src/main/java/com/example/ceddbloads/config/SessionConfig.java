package com.example.ceddbloads.config;

import org.apache.iotdb.session.Session;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.Closeable;
import java.io.IOException;
import java.util.function.Supplier;

@Configuration
public class SessionConfig {

    @Bean
    @ConfigurationProperties(prefix = "iotdb")
    public IotdbProperties iotdbProperties() {
        return new IotdbProperties();
    }

    @Bean
    public IotdbContext iotdbContext() {
        return new IotdbContext();
    }

    @Bean
    public SessionManager sessionManager(IotdbProperties properties, IotdbContext ctx) {
        Supplier<IotdbSession> factory = () -> {
            IotdbProperties p = properties.copyAndOverride(ctx.getOverride());
            return new SessionAdapter(new Session(
                    p.getHost(), p.getPort(), p.getUsername(), p.getPassword(), true
            ), p);
        };
        return new SessionManager(factory);
    }

    public static class IotdbProperties {
        private String host = "127.0.0.1";
        private int port = 6667;
        private String username = "root";
        private String password = "root";
        private int fetchSize = 2048;
        private int connectionTimeoutMs = 5000;

        public String getHost() { return host; }
        public void setHost(String host) { this.host = host; }
        public int getPort() { return port; }
        public void setPort(int port) { this.port = port; }
        public String getUsername() { return username; }
        public void setUsername(String username) { this.username = username; }
        public String getPassword() { return password; }
        public void setPassword(String password) { this.password = password; }
        public int getFetchSize() { return fetchSize; }
        public void setFetchSize(int fetchSize) { this.fetchSize = fetchSize; }
        public int getConnectionTimeoutMs() { return connectionTimeoutMs; }
        public void setConnectionTimeoutMs(int connectionTimeoutMs) { this.connectionTimeoutMs = connectionTimeoutMs; }

        public IotdbProperties copyAndOverride(IotdbOverride o) {
            IotdbProperties p = new IotdbProperties();
            p.host = o != null && o.host != null ? o.host : this.host;
            p.port = o != null && o.port != null ? o.port : this.port;
            p.username = o != null && o.username != null ? o.username : this.username;
            p.password = o != null && o.password != null ? o.password : this.password;
            p.fetchSize = o != null && o.fetchSize != null ? o.fetchSize : this.fetchSize;
            p.connectionTimeoutMs = o != null && o.connectionTimeoutMs != null ? o.connectionTimeoutMs : this.connectionTimeoutMs;
            return p;
        }
    }

    public interface IotdbSession extends Closeable {
        void open() throws Exception;
        void close() throws IOException;
        void setFetchSize(int fetchSize);
        void setQueryTimeout(long timeoutMs);
        Object executeQueryStatement(String sql) throws Exception;
        void executeNonQueryStatement(String sql) throws Exception;
        void insertRecord(String device, long time, java.util.List<String> measurements, java.util.List<String> values) throws Exception;
    }

    static class SessionAdapter implements IotdbSession {
        private final Session session;
        private final IotdbProperties properties;
        private long queryTimeoutMs = 0L;

        SessionAdapter(Session session, IotdbProperties properties) {
            this.session = session;
            this.properties = properties;
        }

        @Override
        public void open() throws Exception {
            session.setFetchSize(properties.getFetchSize());
            session.setEnableRedirection(true);
            session.open();
        }

        @Override
        public void close() throws IOException {
            try {
                session.close();
            } catch (org.apache.iotdb.rpc.IoTDBConnectionException e) {
                throw new IOException(e);
            }
        }

        @Override
        public void setFetchSize(int fetchSize) {
            session.setFetchSize(fetchSize);
        }

        @Override
        public void setQueryTimeout(long timeoutMs) {
            this.queryTimeoutMs = timeoutMs;
        }

        @Override
        public Object executeQueryStatement(String sql) throws Exception {
            if (queryTimeoutMs > 0) {
                return session.executeQueryStatement(sql, queryTimeoutMs);
            }
            return session.executeQueryStatement(sql);
        }

        @Override
        public void executeNonQueryStatement(String sql) throws Exception {
            session.executeNonQueryStatement(sql);
        }

        @Override
        public void insertRecord(String device, long time, java.util.List<String> measurements, java.util.List<String> values) throws Exception {
            session.insertRecord(device, time, measurements, values);
        }
    }

    public static class SessionManager {
        private final Supplier<IotdbSession> factory;

        public SessionManager(Supplier<IotdbSession> factory) {
            this.factory = factory;
        }

        public <T> T withSession(SessionCallback<T> callback) throws Exception {
            try (IotdbSession s = factory.get()) {
                s.open();
                return callback.doInSession(s);
            }
        }
    }

    @FunctionalInterface
    public interface SessionCallback<T> {
        T doInSession(IotdbSession session) throws Exception;
    }
}

class IotdbOverride {
    String host; Integer port; String username; String password; Integer fetchSize; Integer connectionTimeoutMs;
}

class IotdbContext {
    private static final ThreadLocal<IotdbOverride> TL = new ThreadLocal<>();
    public void setOverride(IotdbOverride o) { TL.set(o); }
    public IotdbOverride getOverride() { return TL.get(); }
    public void clear() { TL.remove(); }
}
