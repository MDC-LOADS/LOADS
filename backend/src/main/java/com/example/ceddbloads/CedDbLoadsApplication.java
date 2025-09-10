package com.example.ceddbloads;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class CedDbLoadsApplication {
    public static void main(String[] args) {
        SpringApplication.run(CedDbLoadsApplication.class, args);
    }
}
