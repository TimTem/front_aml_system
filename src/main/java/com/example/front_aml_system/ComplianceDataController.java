package com.example.front_aml_system;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
public class ComplianceDataController {
    private final DatabaseQueryService databaseQueryService;
    private final ClientFlowGraphService clientFlowGraphService;

    public ComplianceDataController(DatabaseQueryService databaseQueryService, ClientFlowGraphService clientFlowGraphService) {
        this.databaseQueryService = databaseQueryService;
        this.clientFlowGraphService = clientFlowGraphService;
    }

    @GetMapping("/operations")
    public Map<String, Object> operations() {
        return Map.of(
                "operations", databaseQueryService.findOperations()
        );
    }

    @GetMapping("/operations/{id}")
    public Map<String, Object> operationDetail(@PathVariable Long id) {
        Map<String, Object> operation = databaseQueryService.findOperation(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Операция не найдена: " + id));

        List<Map<String, Object>> participants = new ArrayList<>();
        for (Map<String, Object> member : databaseQueryService.findMembers(operation.get("id"))) {
            Map<String, Object> participant = new LinkedHashMap<>();
            participant.put("member", member);
            participant.put("client", databaseQueryService.findClient(member.get("client_card_id")).orElse(null));
            participants.add(participant);
        }

        return Map.of(
                "operation", operation,
                "participants", participants
        );
    }

    @GetMapping("/clients")
    public Map<String, Object> clients() {
        List<Map<String, Object>> clients = databaseQueryService.findClients();
        Map<String, List<Map<String, Object>>> contactsByClient = groupByClientId(databaseQueryService.findClientContacts());
        Map<String, List<Map<String, Object>>> addressesByClient = groupByClientId(databaseQueryService.findClientAddresses());
        Map<String, String> countryDictionary = buildCountryDictionary(databaseQueryService.findCountries());

        List<Map<String, Object>> clientProfiles = clients.stream()
                .map(client -> buildClientProfile(client, contactsByClient, addressesByClient, countryDictionary))
                .collect(Collectors.toList());

        return Map.of(
                "clients", clientProfiles
        );
    }

    @GetMapping("/clients/{id}")
    public Map<String, Object> clientDetail(@PathVariable Long id) {
        Map<String, Object> client = databaseQueryService.findClient(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Клиент не найден: " + id));
        Map<String, String> countryDictionary = buildCountryDictionary(databaseQueryService.findCountries());
        List<Map<String, Object>> addresses = databaseQueryService.findClientAddresses(id).stream()
                .map(address -> enrichAddress(address, countryDictionary))
                .collect(Collectors.toList());

        return Map.of(
                "client", client,
                "contacts", databaseQueryService.findClientContacts(id),
                "addresses", addresses
        );
    }

    @GetMapping("/analysis/client-flow")
    public Map<String, Object> clientFlow(
            @RequestParam("clientId") String clientId,
            @RequestParam(value = "limit", defaultValue = "250") int limit,
            @RequestParam(value = "includeLinked", defaultValue = "false") boolean includeLinked
    ) {
        return clientFlowGraphService.buildClientFlow(clientId, limit, includeLinked);
    }

    private Map<String, Object> buildClientProfile(
            Map<String, Object> client,
            Map<String, List<Map<String, Object>>> contactsByClient,
            Map<String, List<Map<String, Object>>> addressesByClient,
            Map<String, String> countryDictionary
    ) {
        String clientId = key(client.get("id"));
        List<Map<String, Object>> addresses = addressesByClient.getOrDefault(clientId, List.of()).stream()
                .map(address -> enrichAddress(address, countryDictionary))
                .collect(Collectors.toList());

        Map<String, Object> profile = new LinkedHashMap<>();
        profile.put("client", client);
        profile.put("contacts", contactsByClient.getOrDefault(clientId, List.of()));
        profile.put("addresses", addresses);
        return profile;
    }

    private Map<String, Object> enrichAddress(Map<String, Object> address, Map<String, String> countryDictionary) {
        Map<String, Object> enriched = new LinkedHashMap<>(address);
        Object countryId = address.get("country_id");
        String countryName = countryDictionary.get(normalizeCountryCode(countryId));
        enriched.put("country_name", countryName);
        enriched.put("country_display", countryName == null ? countryId : countryName + " (" + countryId + ")");
        return enriched;
    }

    private Map<String, List<Map<String, Object>>> groupByClientId(List<Map<String, Object>> rows) {
        return rows.stream()
                .filter(row -> row.get("client_id") != null)
                .collect(Collectors.groupingBy(row -> key(row.get("client_id")), LinkedHashMap::new, Collectors.toList()));
    }

    private Map<String, String> buildCountryDictionary(List<Map<String, Object>> countries) {
        Map<String, String> dictionary = new HashMap<>();
        for (Map<String, Object> country : countries) {
            String name = countryName(country);
            if (name == null) {
                continue;
            }
            countryCodes(country).forEach(code -> dictionary.putIfAbsent(code, name));
        }
        return dictionary;
    }

    private List<String> countryCodes(Map<String, Object> country) {
        List<String> codes = new ArrayList<>();
        List<String> preferredColumns = List.of(
                "alpha2",
                "alpha3",
                "code_alpha2",
                "code_alpha3",
                "iso2",
                "iso3",
                "iso_code",
                "iso_code2",
                "iso_code3",
                "country_code",
                "char_code",
                "short_code",
                "p_code"
        );
        for (String column : preferredColumns) {
            addCountryCode(codes, country.get(column));
        }
        for (Object value : country.values()) {
            String code = normalizeCountryCode(value);
            if (code != null && code.matches("[A-ZА-Я]{2,3}")) {
                codes.add(code);
            }
        }
        return codes;
    }

    private void addCountryCode(List<String> codes, Object value) {
        String code = normalizeCountryCode(value);
        if (code != null && code.length() >= 2 && code.length() <= 3) {
            codes.add(code);
        }
    }

    private String countryName(Map<String, Object> country) {
        List<String> preferredColumns = List.of(
                "name",
                "name_ru",
                "country_name",
                "full_name",
                "p_name",
                "rus_name",
                "ru_name"
        );
        for (String column : preferredColumns) {
            Object value = country.get(column);
            if (value != null && !String.valueOf(value).isBlank()) {
                return String.valueOf(value);
            }
        }
        return country.values().stream()
                .filter(Objects::nonNull)
                .map(String::valueOf)
                .filter(value -> value.matches(".*[А-Яа-яЁё].*"))
                .filter(value -> value.length() > 3)
                .findFirst()
                .orElse(null);
    }

    private String normalizeCountryCode(Object value) {
        if (value == null) {
            return null;
        }
        String code = String.valueOf(value).trim();
        if (code.isBlank()) {
            return null;
        }
        return code.toUpperCase(Locale.ROOT);
    }

    private String key(Object value) {
        return String.valueOf(value);
    }
}
