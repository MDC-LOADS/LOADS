package com.example.ceddbloads.controller;

import com.example.ceddbloads.dto.DevicePageResponse;
import com.example.ceddbloads.service.MetaService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/metadata")
public class MetaController {
    private final MetaService metaService;

    public MetaController(MetaService metaService) {
        this.metaService = metaService;
    }

    @GetMapping("/devices")
    public DevicePageResponse devices(@RequestParam(name = "kw", required = false) String kw,
                                      @RequestParam(name = "page", defaultValue = "0") int page,
                                      @RequestParam(name = "size", defaultValue = "20") int size) throws Exception {
        List<String> items = metaService.listDevices(kw, page, size);
        DevicePageResponse resp = new DevicePageResponse();
        resp.setItems(items);
        resp.setPage(page);
        resp.setSize(size);
        resp.setTotal(items.size()); // NOTE: for demo, using page slice size
        return resp;
    }
}

