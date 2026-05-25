package com.example.front_aml_system;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class ClientFlowGraphService {
    private final DatabaseQueryService databaseQueryService;

    public ClientFlowGraphService(DatabaseQueryService databaseQueryService) {
        this.databaseQueryService = databaseQueryService;
    }

    public Map<String, Object> buildClientFlow(String clientKey, int requestedLimit, boolean includeLinked) {
        if (!StringUtils.hasText(clientKey)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Укажите ID клиента, ИИН/БИН, счет или имя.");
        }

        int limit = Math.max(20, Math.min(requestedLimit, 500));
        List<String> searchKeys = expandClientKeys(clientKey);
        List<Map<String, Object>> anchorOperations = new ArrayList<>();
        for (String searchKey : searchKeys) {
            mergeOperations(anchorOperations, databaseQueryService.findOperationsByClientKey(searchKey, limit));
        }
        anchorOperations = deduplicate(anchorOperations);
        List<Map<String, Object>> operations = new ArrayList<>(anchorOperations);
        operations = operations.stream()
                .sorted(operationComparator())
                .limit(limit)
                .toList();

        List<Map<String, Object>> members = databaseQueryService.findMembersForOperations(operationIds(operations));
        Map<String, List<Map<String, Object>>> membersByOperation = members.stream()
                .collect(Collectors.groupingBy(member -> key(member.get("operation_id")), LinkedHashMap::new, Collectors.toList()));
        Set<String> anchorOperationIds = anchorOperations.stream()
                .map(operation -> key(operation.get("id")))
                .collect(Collectors.toCollection(LinkedHashSet::new));

        GraphBuilder builder = new GraphBuilder(clientKey, searchKeys, anchorOperationIds);
        for (int index = 0; index < operations.size(); index++) {
            Map<String, Object> operation = operations.get(index);
            List<Map<String, Object>> operationMembers = membersByOperation.getOrDefault(key(operation.get("id")), List.of());
            builder.addOperation(operation, operationMembers, index);
        }
        builder.addChronologyLinks();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("query", clientKey);
        response.put("summary", builder.summary());
        response.put("nodes", new ArrayList<>(builder.nodes.values()));
        response.put("links", builder.links);
        response.put("operations", builder.operations);
        response.put("timeline", builder.timeline);
        return response;
    }

    private List<Object> operationIds(List<Map<String, Object>> operations) {
        return operations.stream()
                .map(operation -> operation.get("id"))
                .filter(Objects::nonNull)
                .distinct()
                .toList();
    }

    private List<String> expandClientKeys(String clientKey) {
        Set<String> keys = new LinkedHashSet<>();
        addIdentifier(keys, clientKey);
        parseLong(clientKey).ifPresent(clientId ->
                databaseQueryService.findClient(clientId).ifPresent(client -> {
                    addIdentifier(keys, client.get("id"));
                    addIdentifier(keys, client.get("idn"));
                    addIdentifier(keys, client.get("aml_idn"));
                    addIdentifier(keys, client.get("full_name"));
                }));
        return new ArrayList<>(keys);
    }

    private Optional<Long> parseLong(String value) {
        if (!StringUtils.hasText(value) || !value.trim().matches("\\d{1,18}")) {
            return Optional.empty();
        }
        try {
            return Optional.of(Long.parseLong(value.trim()));
        } catch (NumberFormatException ignored) {
            return Optional.empty();
        }
    }

    private List<Map<String, Object>> deduplicate(List<Map<String, Object>> operations) {
        Map<String, Map<String, Object>> byId = new LinkedHashMap<>();
        for (Map<String, Object> operation : operations) {
            byId.putIfAbsent(key(operation.get("id")), operation);
        }
        return new ArrayList<>(byId.values());
    }

    private List<String> participantIdentifiers(List<Map<String, Object>> members) {
        Set<String> identifiers = new LinkedHashSet<>();
        for (Map<String, Object> member : members) {
            addIdentifier(identifiers, member.get("client_card_id"));
            addIdentifier(identifiers, member.get("clientid"));
            addIdentifier(identifiers, member.get("bsclientid"));
            addIdentifier(identifiers, member.get("account"));
        }
        return new ArrayList<>(identifiers);
    }

    private void addIdentifier(Set<String> identifiers, Object value) {
        if (value != null && StringUtils.hasText(String.valueOf(value))) {
            identifiers.add(String.valueOf(value));
        }
    }

    private void mergeOperations(List<Map<String, Object>> target, List<Map<String, Object>> source) {
        Set<String> existing = target.stream()
                .map(operation -> key(operation.get("id")))
                .collect(Collectors.toCollection(LinkedHashSet::new));
        for (Map<String, Object> operation : source) {
            if (existing.add(key(operation.get("id")))) {
                target.add(operation);
            }
        }
    }

    private Comparator<Map<String, Object>> operationComparator() {
        return Comparator
                .comparing((Map<String, Object> operation) -> text(firstPresent(operation, "operationdatetime", "date_insert", "changedate")))
                .thenComparing(operation -> text(operation.get("id")));
    }

    private Object firstPresent(Map<String, Object> record, String... fields) {
        for (String field : fields) {
            Object value = record.get(field);
            if (value != null && StringUtils.hasText(String.valueOf(value))) {
                return value;
            }
        }
        return "";
    }

    private String key(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private String text(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private final class GraphBuilder {
        private final String clientKey;
        private final Set<String> normalizedClientKeys;
        private final Set<String> anchorOperationIds;
        private final Map<String, Map<String, Object>> nodes = new LinkedHashMap<>();
        private final List<Map<String, Object>> links = new ArrayList<>();
        private final List<Map<String, Object>> operations = new ArrayList<>();
        private final List<Map<String, Object>> timeline = new ArrayList<>();
        private final Map<String, List<Map<String, Object>>> chronologyByParticipant = new LinkedHashMap<>();
        private final Set<String> linkKeys = new LinkedHashSet<>();
        private BigDecimal totalIn = BigDecimal.ZERO;
        private BigDecimal totalOut = BigDecimal.ZERO;

        private GraphBuilder(String clientKey, List<String> searchKeys, Set<String> anchorOperationIds) {
            this.clientKey = clientKey;
            this.normalizedClientKeys = searchKeys.stream()
                    .map(this::normalize)
                    .filter(StringUtils::hasText)
                    .collect(Collectors.toCollection(LinkedHashSet::new));
            this.anchorOperationIds = anchorOperationIds;
        }

        private void addOperation(Map<String, Object> operation, List<Map<String, Object>> members, int index) {
            String operationId = key(operation.get("id"));
            String operationNodeId = "operation:" + operationId;
            BigDecimal amount = amount(operation);
            String currency = text(operation.getOrDefault("currencycode", "KZT"));
            List<Map<String, Object>> senders = members.stream().filter(this::isSender).toList();
            List<Map<String, Object>> receivers = members.stream().filter(this::isReceiver).toList();
            if (senders.isEmpty() && members.size() > 1) {
                senders = List.of(members.get(0));
            }
            if (receivers.isEmpty() && members.size() > 1) {
                receivers = members.subList(1, members.size());
            }

            boolean anchor = anchorOperationIds.contains(operationId);
            String direction = direction(members);
            if ("IN".equals(direction)) {
                totalIn = totalIn.add(amount);
            } else if ("OUT".equals(direction)) {
                totalOut = totalOut.add(amount);
            }

            addNode(operationNodeId, "operation", operationLabel(operation), method(operation), operation, index, anchor);
            for (Map<String, Object> member : members) {
                addParticipantNodes(member, anchor && matchesClient(member));
                addOwnershipLink(member);
                addChronologyCandidate(member, operationNodeId, operation);
            }
            if (!senders.isEmpty() && !receivers.isEmpty()) {
                for (Map<String, Object> sender : senders) {
                    addLink(accountOrParticipantId(sender), operationNodeId, "money", "списание", amount, currency, operationId);
                }
                for (Map<String, Object> receiver : receivers) {
                    addLink(operationNodeId, accountOrParticipantId(receiver), "money", "зачисление", amount, currency, operationId);
                }
            } else {
                for (Map<String, Object> member : members) {
                    addLink(participantId(member), operationNodeId, "participation", "участник", amount, currency, operationId);
                }
            }

            Map<String, Object> operationView = new LinkedHashMap<>();
            operationView.put("id", operationId);
            operationView.put("index", index + 1);
            operationView.put("date", text(firstPresent(operation, "operationdatetime", "date_insert", "changedate")));
            operationView.put("bankOperationId", text(operation.get("bankoperationid")));
            operationView.put("amount", amount);
            operationView.put("currency", currency);
            operationView.put("method", method(operation));
            operationView.put("purpose", text(operation.get("operationreason")));
            operationView.put("direction", direction);
            operationView.put("anchor", anchor);
            operationView.put("sender", membersLabel(senders));
            operationView.put("receiver", membersLabel(receivers));
            operationView.put("counterparty", counterpartyLabel(members));
            operationView.put("operation", operation);
            operationView.put("members", members);
            operations.add(operationView);

            Map<String, Object> timelineItem = new LinkedHashMap<>();
            timelineItem.put("operationId", operationId);
            timelineItem.put("nodeId", operationNodeId);
            timelineItem.put("index", index + 1);
            timelineItem.put("date", operationView.get("date"));
            timelineItem.put("amount", amount);
            timelineItem.put("currency", currency);
            timelineItem.put("direction", direction);
            timelineItem.put("counterparty", operationView.get("counterparty"));
            timelineItem.put("method", operationView.get("method"));
            timeline.add(timelineItem);
        }

        private void addParticipantNodes(Map<String, Object> member, boolean focusClient) {
            String type = focusClient ? "client" : "counterparty";
            addNode(participantId(member), type, participantName(member), participantSubtitle(member), member, null, focusClient);
            if (StringUtils.hasText(text(member.get("account")))) {
                addNode(accountId(member), "account", text(member.get("account")), text(member.get("bankname")), member, null, focusClient);
            }
        }

        private void addNode(String id, String type, String label, String subtitle, Map<String, Object> raw, Integer timelineIndex, boolean focus) {
            Map<String, Object> node = nodes.get(id);
            if (node == null) {
                node = new LinkedHashMap<>();
                node.put("id", id);
                node.put("type", type);
                node.put("label", emptyToDash(label));
                node.put("subtitle", emptyToDash(subtitle));
                node.put("focus", focus);
                node.put("timelineIndex", timelineIndex);
                node.put("raw", raw);
                nodes.put(id, node);
            } else if (focus) {
                node.put("type", "client");
                node.put("focus", true);
            }
        }

        private void addOwnershipLink(Map<String, Object> member) {
            if (StringUtils.hasText(text(member.get("account")))) {
                addLink(participantId(member), accountId(member), "account", "счет", BigDecimal.ZERO, "", key(member.get("operation_id")));
            }
        }

        private void addChronologyCandidate(Map<String, Object> member, String operationNodeId, Map<String, Object> operation) {
            String participantKey = firstText(member.get("account"), member.get("clientid"), member.get("client_card_id"), member.get("name"));
            if (!StringUtils.hasText(participantKey)) {
                return;
            }
            Map<String, Object> candidate = new LinkedHashMap<>();
            candidate.put("participantKey", participantKey);
            candidate.put("operationNodeId", operationNodeId);
            candidate.put("operationId", key(operation.get("id")));
            candidate.put("date", text(firstPresent(operation, "operationdatetime", "date_insert", "changedate")));
            chronologyByParticipant.computeIfAbsent(participantKey, ignored -> new ArrayList<>()).add(candidate);
        }

        private void addChronologyLinks() {
            for (List<Map<String, Object>> candidates : chronologyByParticipant.values()) {
                candidates.sort(Comparator.comparing(candidate -> text(candidate.get("date"))));
                for (int index = 1; index < candidates.size(); index++) {
                    String source = text(candidates.get(index - 1).get("operationNodeId"));
                    String target = text(candidates.get(index).get("operationNodeId"));
                    if (!source.equals(target)) {
                        addLink(source, target, "chronology", "следующая операция", BigDecimal.ZERO, "", text(candidates.get(index).get("operationId")));
                    }
                }
            }
        }

        private Map<String, Object> summary() {
            Map<String, Object> summary = new LinkedHashMap<>();
            summary.put("clientKey", clientKey);
            summary.put("operationCount", operations.size());
            summary.put("nodeCount", nodes.size());
            summary.put("linkCount", links.size());
            summary.put("totalIn", totalIn);
            summary.put("totalOut", totalOut);
            summary.put("firstOperationDate", timeline.isEmpty() ? null : timeline.get(0).get("date"));
            summary.put("lastOperationDate", timeline.isEmpty() ? null : timeline.get(timeline.size() - 1).get("date"));
            return summary;
        }

        private void addLink(String source, String target, String type, String label, BigDecimal amount, String currency, String operationId) {
            if (!StringUtils.hasText(source) || !StringUtils.hasText(target) || source.equals(target)) {
                return;
            }
            String linkKey = source + "|" + target + "|" + type + "|" + operationId;
            if (!linkKeys.add(linkKey)) {
                return;
            }
            Map<String, Object> link = new LinkedHashMap<>();
            link.put("id", "link:" + links.size());
            link.put("source", source);
            link.put("target", target);
            link.put("type", type);
            link.put("label", label);
            link.put("amount", amount);
            link.put("currency", currency);
            link.put("operationId", operationId);
            links.add(link);
        }

        private String direction(List<Map<String, Object>> members) {
            boolean sender = members.stream().anyMatch(member -> matchesClient(member) && isSender(member));
            boolean receiver = members.stream().anyMatch(member -> matchesClient(member) && isReceiver(member));
            if (sender) {
                return "OUT";
            }
            if (receiver) {
                return "IN";
            }
            return members.stream().anyMatch(this::matchesClient) ? "PARTICIPATION" : "LINKED";
        }

        private boolean matchesClient(Map<String, Object> member) {
            boolean exactMatch = values(member.get("client_card_id"), member.get("clientid"), member.get("bsclientid"), member.get("account"))
                    .stream()
                    .map(this::normalize)
                    .anyMatch(normalizedClientKeys::contains);
            if (exactMatch) {
                return true;
            }
            String name = normalize(member.get("name"));
            return normalizedClientKeys.stream()
                    .filter(key -> key.length() > 2)
                    .anyMatch(name::contains);
        }

        private boolean isSender(Map<String, Object> member) {
            return "1".equals(text(member.get("clientrole")));
        }

        private boolean isReceiver(Map<String, Object> member) {
            return "2".equals(text(member.get("clientrole")));
        }

        private BigDecimal amount(Map<String, Object> operation) {
            Object value = firstPresent(operation, "baseamount", "currencyamount", "usdamount");
            if (value instanceof BigDecimal decimal) {
                return decimal;
            }
            if (value instanceof Number number) {
                return BigDecimal.valueOf(number.doubleValue());
            }
            try {
                return new BigDecimal(text(value).replace(" ", "").replace(",", "."));
            } catch (RuntimeException ignored) {
                return BigDecimal.ZERO;
            }
        }

        private String participantId(Map<String, Object> member) {
            return "participant:" + normalize(firstText(member.get("client_card_id"), member.get("clientid"), member.get("bsclientid"), member.get("name"), member.get("id")));
        }

        private String accountId(Map<String, Object> member) {
            return "account:" + normalize(member.get("account"));
        }

        private String accountOrParticipantId(Map<String, Object> member) {
            return StringUtils.hasText(text(member.get("account"))) ? accountId(member) : participantId(member);
        }

        private String participantName(Map<String, Object> member) {
            return firstText(member.get("name"), member.get("clientid"), member.get("client_card_id"), member.get("account"));
        }

        private String participantSubtitle(Map<String, Object> member) {
            List<String> parts = new ArrayList<>();
            if (StringUtils.hasText(text(member.get("clientid")))) {
                parts.add(text(member.get("clientid")));
            }
            if (StringUtils.hasText(text(member.get("bankname")))) {
                parts.add(text(member.get("bankname")));
            }
            if (StringUtils.hasText(text(member.get("countrycode")))) {
                parts.add(text(member.get("countrycode")));
            }
            return String.join(" · ", parts);
        }

        private String operationLabel(Map<String, Object> operation) {
            String id = firstText(operation.get("bankoperationid"), operation.get("id"));
            return "Операция " + id;
        }

        private String method(Map<String, Object> operation) {
            return firstText(operation.get("bsopertype"), operation.get("doctype"), operation.get("abisproduct"), "без типа");
        }

        private String membersLabel(List<Map<String, Object>> members) {
            return members.stream()
                    .map(this::participantName)
                    .filter(StringUtils::hasText)
                    .distinct()
                    .collect(Collectors.joining(", "));
        }

        private String counterpartyLabel(List<Map<String, Object>> members) {
            String counterparty = members.stream()
                    .filter(member -> !matchesClient(member))
                    .map(this::participantName)
                    .filter(StringUtils::hasText)
                    .findFirst()
                    .orElse("");
            return StringUtils.hasText(counterparty) ? counterparty : membersLabel(members);
        }

        private String firstText(Object... values) {
            for (Object value : values) {
                if (value != null && StringUtils.hasText(String.valueOf(value))) {
                    return String.valueOf(value);
                }
            }
            return "";
        }

        private List<Object> values(Object... values) {
            List<Object> result = new ArrayList<>();
            for (Object value : values) {
                if (value != null) {
                    result.add(value);
                }
            }
            return result;
        }

        private String normalize(Object value) {
            return value == null ? "" : String.valueOf(value).trim().toLowerCase(Locale.ROOT);
        }

        private String emptyToDash(String value) {
            return StringUtils.hasText(value) ? value : "-";
        }
    }
}
