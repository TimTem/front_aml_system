package com.example.front_aml_system;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.kafka.clients.producer.KafkaProducer;
import org.apache.kafka.clients.producer.ProducerConfig;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.clients.producer.RecordMetadata;
import org.apache.kafka.common.serialization.StringSerializer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.TimeUnit;

@Service
public class SuspiciousOperationWorkflowService {
    private static final int STATUS_SENT_TO_KFM = 1;
    private static final int STATUS_ARCHIVED = 2;
    private static final int STATUS_SEND_ERROR = 3;

    private final DatabaseQueryService databaseQueryService;
    private final ObjectMapper objectMapper;
    private final String bootstrapServers;
    private final String suspiciousTopic;

    public SuspiciousOperationWorkflowService(
            DatabaseQueryService databaseQueryService,
            @Value("${app.kafka.bootstrap-servers:localhost:9092}") String bootstrapServers,
            @Value("${app.kafka.suspicious-topic:suspicious_operations}") String suspiciousTopic
    ) {
        this.databaseQueryService = databaseQueryService;
        this.objectMapper = new ObjectMapper();
        this.bootstrapServers = bootstrapServers;
        this.suspiciousTopic = suspiciousTopic;
    }

    public Map<String, Object> list(
            String dateFrom,
            String dateTo,
            String scenarioCode,
            String status,
            String client,
            String operationId
    ) {
        return Map.of(
                "operations",
                databaseQueryService.findSuspiciousOperations(dateFrom, dateTo, scenarioCode, status, client, operationId)
        );
    }

    public Map<String, Object> detail(Object id) {
        Map<String, Object> operation = findSuspiciousOperation(id);
        List<Map<String, Object>> relatedOperations = relatedOperations(operation);
        return Map.of(
                "operation", operation,
                "members", databaseQueryService.findSuspiciousMembers(id),
                "aiReviews", databaseQueryService.findAiReviews(id),
                "relatedOperations", relatedOperations
        );
    }

    public Map<String, Object> archive(Object id) {
        findSuspiciousOperation(id);
        updateStatus(id, STATUS_ARCHIVED);
        return actionResult(id, STATUS_ARCHIVED, "ARCHIVED", "Операция перенесена в архив.", Map.of());
    }

    public Map<String, Object> sendToKfm(Object id) {
        Map<String, Object> payload = kafkaPayload(id);
        String key = key(payload);
        String json = toJson(payload);
        try {
            RecordMetadata metadata = publish(key, json);
            updateStatus(id, STATUS_SENT_TO_KFM);
            return actionResult(id, STATUS_SENT_TO_KFM, "SENT_TO_KFM", "Операция отправлена в гос. органы.", Map.of(
                    "topic", metadata.topic(),
                    "partition", metadata.partition(),
                    "offset", metadata.offset()
            ));
        } catch (Exception exception) {
            updateStatus(id, STATUS_SEND_ERROR);
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Не удалось отправить операцию в Kafka topic " + suspiciousTopic + ". Статус операции изменен на 3.",
                    exception
            );
        }
    }

    private Map<String, Object> kafkaPayload(Object id) {
        Map<String, Object> detail = detail(id);
        Map<String, Object> operation = new LinkedHashMap<>(map(detail.get("operation")));
        operation.put("send_to_kfm_bool", STATUS_SENT_TO_KFM);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("messageType", "SUSPICIOUS_OPERATION");
        payload.put("topic", suspiciousTopic);
        payload.put("generatedAt", OffsetDateTime.now().toString());
        payload.put("status", Map.of(
                "field", "send_to_kfm_bool",
                "value", STATUS_SENT_TO_KFM
        ));
        payload.put("operation", operation);
        payload.put("members", detail.get("members"));
        payload.put("aiReviews", detail.get("aiReviews"));
        payload.put("relatedOperations", detail.get("relatedOperations"));
        return payload;
    }

    private RecordMetadata publish(String key, String json) throws Exception {
        Properties properties = new Properties();
        properties.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
        properties.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class.getName());
        properties.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, StringSerializer.class.getName());
        properties.put(ProducerConfig.ACKS_CONFIG, "all");
        properties.put(ProducerConfig.DELIVERY_TIMEOUT_MS_CONFIG, "15000");
        properties.put(ProducerConfig.REQUEST_TIMEOUT_MS_CONFIG, "5000");
        properties.put(ProducerConfig.MAX_BLOCK_MS_CONFIG, "5000");

        try (KafkaProducer<String, String> producer = new KafkaProducer<>(properties)) {
            return producer.send(new ProducerRecord<>(suspiciousTopic, key, json)).get(12, TimeUnit.SECONDS);
        }
    }

    private Map<String, Object> findSuspiciousOperation(Object id) {
        return databaseQueryService.findSuspiciousOperation(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Выявленная операция не найдена: " + id));
    }

    private void updateStatus(Object id, int status) {
        int updated = databaseQueryService.updateSuspiciousKfmStatus(id, status);
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Выявленная операция не найдена: " + id);
        }
    }

    private List<Map<String, Object>> relatedOperations(Map<String, Object> suspiciousOperation) {
        List<Map<String, Object>> result = new ArrayList<>();
        for (String operationId : relatedOperationIds(suspiciousOperation)) {
            databaseQueryService.findOperation(sqlId(operationId)).ifPresent(operation -> {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("operation", operation);
                item.put("members", databaseQueryService.findMembers(operation.get("id")));
                result.add(item);
            });
        }
        return result;
    }

    private List<String> relatedOperationIds(Map<String, Object> suspiciousOperation) {
        String raw = text(suspiciousOperation.get("p_operation_list"));
        if (!StringUtils.hasText(raw)) {
            raw = text(suspiciousOperation.get("p_offlineoperationid"));
        }
        List<String> result = new ArrayList<>();
        for (String value : raw.split("[|,;\\s]+")) {
            if (StringUtils.hasText(value) && !result.contains(value.trim())) {
                result.add(value.trim());
            }
        }
        return result;
    }

    private Map<String, Object> actionResult(Object id, int status, String action, String message, Map<String, Object> kafka) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", id);
        result.put("action", action);
        result.put("send_to_kfm_bool", status);
        result.put("message", message);
        result.put("kafka", kafka);
        return result;
    }

    private String key(Map<String, Object> payload) {
        Map<String, Object> operation = map(payload.get("operation"));
        return firstText(operation.get("p_bankoperationid"), operation.get("p_offlineoperationid"), operation.get("id"));
    }

    private String toJson(Map<String, Object> payload) {
        try {
            return objectMapper.writeValueAsString(payload);
        } catch (JsonProcessingException exception) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Не удалось сформировать JSON для Kafka.", exception);
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> map(Object value) {
        return value instanceof Map<?, ?> map ? (Map<String, Object>) map : Map.of();
    }

    private String firstText(Object... values) {
        for (Object value : values) {
            String text = text(value);
            if (StringUtils.hasText(text)) {
                return text;
            }
        }
        return "";
    }

    private String text(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private Object sqlId(String value) {
        if (value != null && value.matches("\\d{1,18}")) {
            try {
                return Long.parseLong(value);
            } catch (NumberFormatException ignored) {
                return value;
            }
        }
        return value;
    }
}
