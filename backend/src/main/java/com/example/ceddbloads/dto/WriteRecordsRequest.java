package com.example.ceddbloads.dto;

import javax.validation.constraints.NotEmpty;
import java.util.List;

public class WriteRecordsRequest {
    @NotEmpty
    private List<Record> records;

    public List<Record> getRecords() { return records; }
    public void setRecords(List<Record> records) { this.records = records; }

    public static class Record {
        @NotEmpty
        private String device;
        @NotEmpty
        private List<String> measurements;
        @NotEmpty
        private List<String> values; // string values (IoTDB will parse types)
        private long timestamp;

        public String getDevice() { return device; }
        public void setDevice(String device) { this.device = device; }
        public List<String> getMeasurements() { return measurements; }
        public void setMeasurements(List<String> measurements) { this.measurements = measurements; }
        public List<String> getValues() { return values; }
        public void setValues(List<String> values) { this.values = values; }
        public long getTimestamp() { return timestamp; }
        public void setTimestamp(long timestamp) { this.timestamp = timestamp; }
    }
}
