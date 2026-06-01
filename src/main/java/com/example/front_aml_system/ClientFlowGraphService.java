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
    private static final int MAX_TRACE_DEPTH = 8;

    private final DatabaseQueryService databaseQueryService;

    public ClientFlowGraphService(DatabaseQueryService databaseQueryService) {
        this.databaseQueryService = databaseQueryService;
    }

    public Map<String, Object> buildClientFlow(String clientKey, int requestedLimit, boolean includeLinked) {
        if (!StringUtils.hasText(clientKey)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Укажите ИИН/БИН или идентификатор клиента.");
        }

        int limit = Math.max(20, Math.min(requestedLimit, 500));
        List<String> searchKeys = expandClientKeys(clientKey);
        List<OperationBundle> operationTrail = traceMoneyTrail(searchKeys, limit);

        if (operationTrail.isEmpty()) {
            operationTrail = directOperations(searchKeys, limit);
        }

        GraphBuilder builder = new GraphBuilder(clientKey, searchKeys);
        for (int index = 0; index < operationTrail.size(); index++) {
            OperationBundle bundle = operationTrail.get(index);
            builder.addOperation(bundle.operation(), bundle.members(), index);
        }

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("query", clientKey);
        response.put("summary", builder.summary());
        response.put("nodes", new ArrayList<>(builder.nodes.values()));
        response.put("links", builder.links);
        response.put("operations", builder.operations);
        response.put("timeline", builder.timeline);
        return response;
    }

    private List<OperationBundle> traceMoneyTrail(List<String> searchKeys, int limit) {
        Map<String, OperationBundle> included = new LinkedHashMap<>();
        Map<String, FrontierParticipant> frontier = new LinkedHashMap<>();
        Map<String, String> processedActiveFrom = new LinkedHashMap<>();
        String rootKey = "root:" + searchKeys.stream().map(this::normalize).collect(Collectors.joining("|"));
        frontier.put(rootKey, new FrontierParticipant(rootKey, searchKeys, "", 0));

        for (int depth = 0; depth < MAX_TRACE_DEPTH && !frontier.isEmpty() && included.size() < limit; depth++) {
            List<FrontierParticipant> current = frontier.values().stream()
                    .filter(participant -> shouldProcessParticipant(participant, processedActiveFrom))
                    .toList();
            frontier.clear();
            if (current.isEmpty()) {
                break;
            }

            List<String> queryKeys = current.stream()
                    .flatMap(participant -> participant.identifiers().stream())
                    .filter(StringUtils::hasText)
                    .distinct()
                    .toList();
            if (queryKeys.isEmpty()) {
                break;
            }

            List<Map<String, Object>> operations = deduplicate(
                    databaseQueryService.findOperationsByParticipantIdentifiers(queryKeys, Math.max(limit, 100))
            ).stream()
                    .sorted(operationComparator())
                    .toList();
            Map<String, List<Map<String, Object>>> membersByOperation = groupMembersByOperation(operations);

            for (Map<String, Object> operation : operations) {
                if (included.size() >= limit) {
                    break;
                }

                String operationDate = operationDate(operation);
                List<Map<String, Object>> members = membersByOperation.getOrDefault(key(operation.get("id")), List.of());
                List<Map<String, Object>> senders = senderMembers(members);
                List<Map<String, Object>> receivers = receiverMembers(members);

                Optional<FrontierParticipant> sourceParticipant = current.stream()
                        .filter(participant -> isOnOrAfter(operationDate, participant.activeFrom()))
                        .filter(participant -> senders.stream().anyMatch(sender -> memberMatches(sender, participant.identifiers())))
                        .min(Comparator.comparingInt(FrontierParticipant::level));
                if (sourceParticipant.isEmpty()) {
                    continue;
                }

                String operationId = key(operation.get("id"));
                included.putIfAbsent(operationId, new OperationBundle(operation, members));

                for (Map<String, Object> receiver : receivers) {
                    List<String> receiverIdentifiers = participantIdentifiers(receiver);
                    if (receiverIdentifiers.isEmpty()) {
                        continue;
                    }
                    String participantKey = participantCanonicalKey(receiver);
                    FrontierParticipant nextParticipant = new FrontierParticipant(
                            participantKey,
                            receiverIdentifiers,
                            operationDate,
                            sourceParticipant.get().level() + 2
                    );
                    frontier.merge(participantKey, nextParticipant, this::earlierFrontierParticipant);
                }
            }
        }

        return included.values().stream()
                .sorted(Comparator.comparing((OperationBundle bundle) -> operationDate(bundle.operation()))
                        .thenComparing(bundle -> key(bundle.operation().get("id"))))
                .limit(limit)
                .toList();
    }

    private boolean shouldProcessParticipant(FrontierParticipant participant, Map<String, String> processedActiveFrom) {
        String previousActiveFrom = processedActiveFrom.get(participant.canonicalKey());
        if (previousActiveFrom != null && isOnOrAfter(participant.activeFrom(), previousActiveFrom)) {
            return false;
        }
        processedActiveFrom.put(participant.canonicalKey(), participant.activeFrom());
        return true;
    }

    private FrontierParticipant earlierFrontierParticipant(FrontierParticipant current, FrontierParticipant incoming) {
        if (isBefore(incoming.activeFrom(), current.activeFrom())) {
            return incoming;
        }
        if (incoming.activeFrom().equals(current.activeFrom()) && incoming.level() < current.level()) {
            return incoming;
        }
        return current;
    }

    private List<OperationBundle> directOperations(List<String> searchKeys, int limit) {
        List<Map<String, Object>> operations = new ArrayList<>();
        for (String searchKey : searchKeys) {
            mergeOperations(operations, databaseQueryService.findOperationsByClientKey(searchKey, limit));
        }
        return bundleOperations(deduplicate(operations).stream()
                .sorted(operationComparator())
                .limit(limit)
                .toList());
    }

    private List<OperationBundle> bundleOperations(List<Map<String, Object>> operations) {
        Map<String, List<Map<String, Object>>> membersByOperation = groupMembersByOperation(operations);
        return operations.stream()
                .map(operation -> new OperationBundle(
                        operation,
                        membersByOperation.getOrDefault(key(operation.get("id")), List.of())
                ))
                .toList();
    }

    private Map<String, List<Map<String, Object>>> groupMembersByOperation(List<Map<String, Object>> operations) {
        List<Map<String, Object>> members = databaseQueryService.findMembersForOperations(operationIds(operations));
        return members.stream()
                .collect(Collectors.groupingBy(member -> key(member.get("operation_id")), LinkedHashMap::new, Collectors.toList()));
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
        for (Map<String, Object> client : databaseQueryService.findClientsByKey(clientKey, 10)) {
            addIdentifier(keys, client.get("id"));
            addIdentifier(keys, client.get("idn"));
            addIdentifier(keys, client.get("aml_idn"));
            addIdentifier(keys, client.get("full_name"));
        }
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

    private List<String> participantIdentifiers(Map<String, Object> member) {
        Set<String> identifiers = new LinkedHashSet<>();
        addIdentifier(identifiers, member.get("clientid"));
        addIdentifier(identifiers, member.get("bsclientid"));
        if (identifiers.isEmpty()) {
            addIdentifier(identifiers, member.get("client_card_id"));
        }
        addIdentifier(identifiers, member.get("name"));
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
                .comparing(this::operationDate)
                .thenComparing(operation -> text(operation.get("id")));
    }

    private List<Map<String, Object>> senderMembers(List<Map<String, Object>> members) {
        List<Map<String, Object>> senders = members.stream().filter(this::isSender).toList();
        if (senders.isEmpty() && members.size() > 1) {
            return List.of(members.get(0));
        }
        return senders;
    }

    private List<Map<String, Object>> receiverMembers(List<Map<String, Object>> members) {
        List<Map<String, Object>> receivers = members.stream().filter(this::isReceiver).toList();
        if (receivers.isEmpty() && members.size() > 1) {
            return members.subList(1, members.size());
        }
        return receivers;
    }

    private boolean memberMatches(Map<String, Object> member, List<String> identifiers) {
        Set<String> normalizedIdentifiers = identifiers.stream()
                .map(this::normalize)
                .filter(StringUtils::hasText)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        boolean primaryMatch = values(member.get("clientid"), member.get("bsclientid"), member.get("name"))
                .stream()
                .map(this::normalize)
                .anyMatch(normalizedIdentifiers::contains);
        if (primaryMatch) {
            return true;
        }
        if (StringUtils.hasText(text(member.get("clientid"))) || StringUtils.hasText(text(member.get("bsclientid")))) {
            return false;
        }
        return normalizedIdentifiers.contains(normalize(member.get("client_card_id")));
    }

    private boolean isSender(Map<String, Object> member) {
        return "1".equals(text(member.get("clientrole")));
    }

    private boolean isReceiver(Map<String, Object> member) {
        return "2".equals(text(member.get("clientrole")));
    }

    private boolean isOnOrAfter(String date, String lowerBound) {
        return !StringUtils.hasText(lowerBound) || !StringUtils.hasText(date) || date.compareTo(lowerBound) >= 0;
    }

    private boolean isBefore(String left, String right) {
        if (!StringUtils.hasText(right)) {
            return false;
        }
        if (!StringUtils.hasText(left)) {
            return true;
        }
        return left.compareTo(right) < 0;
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

    private String operationDate(Map<String, Object> operation) {
        return text(firstPresent(operation, "operationdatetime", "date_insert", "changedate"));
    }

    private String method(Map<String, Object> operation) {
        return firstText(operation.get("bsopertype"), operation.get("doctype"), operation.get("abisproduct"), "без типа");
    }

    private String participantCanonicalKey(Map<String, Object> member) {
        String value = firstText(member.get("clientid"), member.get("bsclientid"), member.get("client_card_id"), member.get("name"), member.get("id"));
        return normalize(value);
    }

    private String key(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private String text(Object value) {
        return value == null ? "" : String.valueOf(value);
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

    private record OperationBundle(Map<String, Object> operation, List<Map<String, Object>> members) {
    }

    private record FrontierParticipant(String canonicalKey, List<String> identifiers, String activeFrom, int level) {
    }

    private final class GraphBuilder {
        private final String clientKey;
        private final Set<String> normalizedClientKeys;
        private final Map<String, Map<String, Object>> nodes = new LinkedHashMap<>();
        private final List<Map<String, Object>> links = new ArrayList<>();
        private final List<Map<String, Object>> operations = new ArrayList<>();
        private final List<Map<String, Object>> timeline = new ArrayList<>();
        private final Map<String, Integer> participantLevels = new LinkedHashMap<>();
        private final Set<String> linkKeys = new LinkedHashSet<>();
        private BigDecimal totalIn = BigDecimal.ZERO;
        private BigDecimal totalOut = BigDecimal.ZERO;
        private BigDecimal trailTotal = BigDecimal.ZERO;

        private GraphBuilder(String clientKey, List<String> searchKeys) {
            this.clientKey = clientKey;
            this.normalizedClientKeys = searchKeys.stream()
                    .map(ClientFlowGraphService.this::normalize)
                    .filter(StringUtils::hasText)
                    .collect(Collectors.toCollection(LinkedHashSet::new));
        }

        private void addOperation(Map<String, Object> operation, List<Map<String, Object>> members, int index) {
            String operationId = key(operation.get("id"));
            String operationNodeId = "operation:" + operationId;
            BigDecimal amount = amount(operation);
            String currency = text(operation.getOrDefault("currencycode", "KZT"));
            List<Map<String, Object>> senders = senderMembers(members);
            List<Map<String, Object>> receivers = receiverMembers(members);
            boolean anchor = members.stream().anyMatch(this::matchesClient);
            int senderLevel = senderLevel(senders, anchor);
            int operationLevel = senderLevel + 1;

            for (Map<String, Object> sender : senders) {
                addParticipantNode(sender, matchesClient(sender), senderLevel, index);
            }
            addNode(operationNodeId, "operation", operationLabel(operation), operationSubtitle(operation, amount, currency), operation, operationLevel, index, anchor);
            for (Map<String, Object> receiver : receivers) {
                addParticipantNode(receiver, matchesClient(receiver), operationLevel + 1, index);
            }

            for (Map<String, Object> sender : senders) {
                addLink(participantId(sender), operationNodeId, "money", "отправитель", amount, currency, operationId);
            }
            for (Map<String, Object> receiver : receivers) {
                addLink(operationNodeId, participantId(receiver), "money", "получатель", amount, currency, operationId);
            }
            if (senders.isEmpty() && receivers.isEmpty()) {
                for (Map<String, Object> member : members) {
                    addParticipantNode(member, matchesClient(member), operationLevel + 1, index);
                    addLink(participantId(member), operationNodeId, "participation", "участник", amount, currency, operationId);
                }
            }

            if (senders.stream().anyMatch(this::matchesClient)) {
                totalOut = totalOut.add(amount);
            }
            if (receivers.stream().anyMatch(this::matchesClient)) {
                totalIn = totalIn.add(amount);
            }
            trailTotal = trailTotal.add(amount);

            Map<String, Object> operationView = new LinkedHashMap<>();
            operationView.put("id", operationId);
            operationView.put("index", index + 1);
            operationView.put("date", operationDate(operation));
            operationView.put("bankOperationId", text(operation.get("bankoperationid")));
            operationView.put("amount", amount);
            operationView.put("currency", currency);
            operationView.put("method", method(operation));
            operationView.put("purpose", text(operation.get("operationreason")));
            operationView.put("direction", direction(senders, receivers));
            operationView.put("anchor", anchor);
            operationView.put("sender", membersLabel(senders));
            operationView.put("receiver", membersLabel(receivers));
            operationView.put("counterparty", counterpartyLabel(senders, receivers));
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
            timelineItem.put("direction", operationView.get("direction"));
            timelineItem.put("sender", operationView.get("sender"));
            timelineItem.put("receiver", operationView.get("receiver"));
            timelineItem.put("counterparty", operationView.get("counterparty"));
            timelineItem.put("method", operationView.get("method"));
            timeline.add(timelineItem);
        }

        private int senderLevel(List<Map<String, Object>> senders, boolean anchor) {
            return senders.stream()
                    .map(this::participantId)
                    .map(participantLevels::get)
                    .filter(Objects::nonNull)
                    .min(Integer::compareTo)
                    .orElse(anchor ? 0 : 0);
        }

        private void addParticipantNode(Map<String, Object> member, boolean focusClient, int level, int row) {
            String type = focusClient ? "client" : "participant";
            String id = participantId(member);
            participantLevels.merge(id, level, Math::min);
            addNode(id, type, participantName(member), participantSubtitle(member), member, level, row, focusClient);
        }

        private void addNode(String id, String type, String label, String subtitle, Map<String, Object> raw, int level, int row, boolean focus) {
            Map<String, Object> node = nodes.get(id);
            if (node == null) {
                node = new LinkedHashMap<>();
                node.put("id", id);
                node.put("type", type);
                node.put("label", emptyToDash(label));
                node.put("subtitle", emptyToDash(subtitle));
                node.put("focus", focus);
                node.put("level", level);
                node.put("row", row);
                node.put("raw", raw);
                nodes.put(id, node);
                return;
            }

            if (focus) {
                node.put("type", "client");
                node.put("focus", true);
            }
            node.put("level", Math.min(numberValue(node.get("level")), level));
            node.put("row", Math.min(numberValue(node.get("row")), row));
        }

        private Map<String, Object> summary() {
            Map<String, Object> summary = new LinkedHashMap<>();
            summary.put("clientKey", clientKey);
            summary.put("operationCount", operations.size());
            summary.put("participantCount", nodes.values().stream().filter(node -> !"operation".equals(node.get("type"))).count());
            summary.put("nodeCount", nodes.size());
            summary.put("linkCount", links.size());
            summary.put("totalIn", totalIn);
            summary.put("totalOut", totalOut);
            summary.put("trailTotal", trailTotal);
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

        private String direction(List<Map<String, Object>> senders, List<Map<String, Object>> receivers) {
            if (senders.stream().anyMatch(this::matchesClient)) {
                return "OUT";
            }
            if (receivers.stream().anyMatch(this::matchesClient)) {
                return "IN";
            }
            return "LINKED";
        }

        private boolean matchesClient(Map<String, Object> member) {
            boolean primaryMatch = values(member.get("clientid"), member.get("bsclientid"), member.get("name"))
                    .stream()
                    .map(ClientFlowGraphService.this::normalize)
                    .anyMatch(normalizedClientKeys::contains);
            if (primaryMatch) {
                return true;
            }
            if (StringUtils.hasText(text(member.get("clientid"))) || StringUtils.hasText(text(member.get("bsclientid")))) {
                return false;
            }
            return normalizedClientKeys.contains(normalize(member.get("client_card_id")));
        }

        private String participantId(Map<String, Object> member) {
            return "participant:" + participantCanonicalKey(member);
        }

        private String participantName(Map<String, Object> member) {
            return firstText(member.get("name"), member.get("clientid"), member.get("client_card_id"));
        }

        private String participantSubtitle(Map<String, Object> member) {
            List<String> parts = new ArrayList<>();
            if (StringUtils.hasText(text(member.get("clientid")))) {
                parts.add(text(member.get("clientid")));
            }
            if (StringUtils.hasText(text(member.get("countrycode")))) {
                parts.add(text(member.get("countrycode")));
            }
            if (StringUtils.hasText(text(member.get("bankname")))) {
                parts.add(text(member.get("bankname")));
            }
            return String.join(" · ", parts);
        }

        private String operationLabel(Map<String, Object> operation) {
            String id = firstText(operation.get("bankoperationid"), operation.get("id"));
            return "Операция " + id;
        }

        private String operationSubtitle(Map<String, Object> operation, BigDecimal amount, String currency) {
            return formatPlainAmount(amount) + " " + currency + " · " + method(operation);
        }

        private String membersLabel(List<Map<String, Object>> members) {
            return members.stream()
                    .map(this::participantName)
                    .filter(StringUtils::hasText)
                    .distinct()
                    .collect(Collectors.joining(", "));
        }

        private String counterpartyLabel(List<Map<String, Object>> senders, List<Map<String, Object>> receivers) {
            String receiver = receivers.stream()
                    .filter(member -> !matchesClient(member))
                    .map(this::participantName)
                    .filter(StringUtils::hasText)
                    .findFirst()
                    .orElse("");
            if (StringUtils.hasText(receiver)) {
                return receiver;
            }
            return senders.stream()
                    .filter(member -> !matchesClient(member))
                    .map(this::participantName)
                    .filter(StringUtils::hasText)
                    .findFirst()
                    .orElse(membersLabel(receivers));
        }

        private String emptyToDash(String value) {
            return StringUtils.hasText(value) ? value : "-";
        }

        private int numberValue(Object value) {
            return value instanceof Number number ? number.intValue() : Integer.MAX_VALUE;
        }

        private String formatPlainAmount(BigDecimal value) {
            return value == null ? "0" : value.stripTrailingZeros().toPlainString();
        }
    }
}
