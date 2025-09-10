package com.example.ceddbloads;

import org.apache.iotdb.session.Session;

import java.util.Arrays;
import java.util.List;

public class SeedDataMain {
    public static void main(String[] args) throws Exception {
        String host = System.getenv().getOrDefault("IOTDB_HOST", "127.0.0.1");
        int port = Integer.parseInt(System.getenv().getOrDefault("IOTDB_THRIFT_PORT", "6667"));
        String username = System.getenv().getOrDefault("IOTDB_USERNAME", "root");
        String password = System.getenv().getOrDefault("IOTDB_PASSWORD", "root");
        String device = "root.demo.dev1";
        List<String> measurements = Arrays.asList("t1", "t2", "t3");

        try (Session session = new Session(host, port, username, password)) {
            session.open();
            long start = System.currentTimeMillis() - 10_000L;
            for (int i = 0; i < 10_000; i++) {
                long ts = start + i;
                List<String> values = Arrays.asList(
                        String.valueOf(Math.sin(i / 50.0) * 100),
                        String.valueOf(Math.cos(i / 50.0) * 50 + 50),
                        String.valueOf((i % 100) * 1.0)
                );
                session.insertRecord(device, ts, measurements, values);
                if (i % 1000 == 0) {
                    System.out.println("Inserted " + i + " records...");
                }
            }
            System.out.println("Seed data inserted into " + device);
        }
    }
}

