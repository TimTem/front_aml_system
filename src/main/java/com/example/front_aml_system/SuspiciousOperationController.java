package com.example.front_aml_system;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/aml/detected")
public class SuspiciousOperationController {
    private final SuspiciousOperationWorkflowService suspiciousOperationWorkflowService;

    public SuspiciousOperationController(SuspiciousOperationWorkflowService suspiciousOperationWorkflowService) {
        this.suspiciousOperationWorkflowService = suspiciousOperationWorkflowService;
    }

    @GetMapping
    public Map<String, Object> list(
            @RequestParam(value = "dateFrom", required = false) String dateFrom,
            @RequestParam(value = "dateTo", required = false) String dateTo,
            @RequestParam(value = "scenarioCode", required = false) String scenarioCode,
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "client", required = false) String client,
            @RequestParam(value = "operationId", required = false) String operationId
    ) {
        return suspiciousOperationWorkflowService.list(dateFrom, dateTo, scenarioCode, status, client, operationId);
    }

    @GetMapping("/{id}")
    public Map<String, Object> detail(@PathVariable Long id) {
        return suspiciousOperationWorkflowService.detail(id);
    }

    @PostMapping("/{id}/archive")
    public Map<String, Object> archive(@PathVariable Long id) {
        return suspiciousOperationWorkflowService.archive(id);
    }

    @PostMapping({"/{id}/send-to-kfm", "/{id}/send"})
    public Map<String, Object> sendToKfm(@PathVariable Long id) {
        return suspiciousOperationWorkflowService.sendToKfm(id);
    }
}
