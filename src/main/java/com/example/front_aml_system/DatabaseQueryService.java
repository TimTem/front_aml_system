package com.example.front_aml_system;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.Date;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class DatabaseQueryService {
    private static final DateTimeFormatter DATE_TIME_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final String url;
    private final String username;
    private final String password;
    private final String driverClassName;
    private final String operationsTable;
    private final String membersTable;
    private final String clientsTable;
    private final String clientContactsTable;
    private final String clientAddressTable;
    private final String countryTable;
    private final String suspiciousOperationsTable;
    private final String suspiciousMembersTable;
    private final String aiReviewsTable;
    private final String suspiciousKfmStatusColumn;

    public DatabaseQueryService(
            @Value("${spring.datasource.url:}") String url,
            @Value("${spring.datasource.username:}") String username,
            @Value("${spring.datasource.password:}") String password,
            @Value("${spring.datasource.driver-class-name:org.postgresql.Driver}") String driverClassName,
            @Value("${app.db.operations-table:tb_offlineoperations}") String operationsTable,
            @Value("${app.db.members-table:tb_offlinemembers}") String membersTable,
            @Value("${app.db.clients-table:clients}") String clientsTable,
            @Value("${app.db.client-contacts-table:client_contacts}") String clientContactsTable,
            @Value("${app.db.client-address-table:client_address}") String clientAddressTable,
            @Value("${app.db.country-table:tb_dict_country}") String countryTable,
            @Value("${app.db.suspicious-operations-table:tb_suspiciousoperations}") String suspiciousOperationsTable,
            @Value("${app.db.suspicious-members-table:tb_susp_members}") String suspiciousMembersTable,
            @Value("${app.db.ai-reviews-table:aml_ai_reviews}") String aiReviewsTable,
            @Value("${app.db.suspicious-kfm-status-column:p_sendtokfmbool}") String suspiciousKfmStatusColumn
    ) {
        this.url = url;
        this.username = username;
        this.password = password;
        this.driverClassName = driverClassName;
        this.operationsTable = requireSafeTableName(operationsTable);
        this.membersTable = requireSafeTableName(membersTable);
        this.clientsTable = requireSafeTableName(clientsTable);
        this.clientContactsTable = requireSafeTableName(clientContactsTable);
        this.clientAddressTable = requireSafeTableName(clientAddressTable);
        this.countryTable = requireSafeTableName(countryTable);
        this.suspiciousOperationsTable = requireSafeTableName(suspiciousOperationsTable);
        this.suspiciousMembersTable = requireSafeTableName(suspiciousMembersTable);
        this.aiReviewsTable = requireSafeTableName(aiReviewsTable);
        this.suspiciousKfmStatusColumn = requireSafeColumnName(suspiciousKfmStatusColumn);
    }

    public String operationsSource() {
        return "select * from " + operationsTable;
    }

    public String operationSource() {
        return "select * from " + operationsTable + " where id = :id";
    }

    public String membersSource() {
        return "select * from " + membersTable + " where operation_id = :operationId";
    }

    public String clientSource() {
        return "select * from " + clientsTable + " where id = :clientCardId";
    }

    public String clientContactsByClientSource() {
        return "select * from " + clientContactsTable + " where client_id = :clientId order by contact_type_code, id";
    }

    public String clientAddressesByClientSource() {
        return "select * from " + clientAddressTable + " where client_id = :clientId order by address_type_id, id";
    }

    public String clientsSource() {
        return "select * from " + clientsTable + " order by id";
    }

    public String clientContactsSource() {
        return "select * from " + clientContactsTable + " order by client_id, contact_type_code, id";
    }

    public String clientAddressSource() {
        return "select * from " + clientAddressTable + " order by client_id, address_type_id, id";
    }

    public String countrySource() {
        return "select * from " + countryTable;
    }

    public List<Map<String, Object>> findOperations() {
        return query(operationsSource());
    }

    public Optional<Map<String, Object>> findOperation(Object operationId) {
        return queryOne("select * from " + operationsTable + " where id = ?", operationId);
    }

    public List<Map<String, Object>> findMembers(Object operationId) {
        return query("select * from " + membersTable + " where operation_id = ?", operationId);
    }

    public Optional<Map<String, Object>> findClient(Object clientCardId) {
        if (clientCardId == null || String.valueOf(clientCardId).isBlank()) {
            return Optional.empty();
        }
        return queryOne("select * from " + clientsTable + " where id = ?", clientCardId);
    }

    public List<Map<String, Object>> findClientsByKey(String clientKey, int limit) {
        String exact = clientKey == null ? "" : clientKey.trim().toLowerCase(Locale.ROOT);
        String like = "%" + exact + "%";
        return query("""
                select *
                  from %s
                 where lower(coalesce(cast(id as text), '')) = ?
                    or lower(coalesce(idn, '')) = ?
                    or lower(coalesce(aml_idn, '')) = ?
                    or lower(coalesce(full_name, '')) like ?
                 order by id
                 limit ?
                """.formatted(clientsTable), exact, exact, exact, like, limit);
    }

    public List<Map<String, Object>> findClients() {
        return query(clientsSource());
    }

    public List<Map<String, Object>> findClientContacts() {
        return query(clientContactsSource());
    }

    public List<Map<String, Object>> findClientAddresses() {
        return query(clientAddressSource());
    }

    public List<Map<String, Object>> findClientContacts(Object clientId) {
        return query("select * from " + clientContactsTable + " where client_id = ? order by contact_type_code, id", clientId);
    }

    public List<Map<String, Object>> findClientAddresses(Object clientId) {
        return query("select * from " + clientAddressTable + " where client_id = ? order by address_type_id, id", clientId);
    }

    public List<Map<String, Object>> findCountries() {
        return query(countrySource());
    }

    public List<Map<String, Object>> findSuspiciousOperations(
            String dateFrom,
            String dateTo,
            String scenarioCode,
            String status,
            String client,
            String operationId
    ) {
        List<Object> params = new ArrayList<>();
        StringBuilder sql = new StringBuilder("""
                select s.*,
                       coalesce(s.p_date_insert, s.changedate, s.p_mess_date) as detected_at,
                       ai.risk_level as ai_risk_level,
                       ai.comment as ai_comment,
                       ai.status as ai_status
                  from %s s
                  left join lateral (
                       select r.risk_level, r.comment, r.status
                         from %s r
                        where r.suspicious_operation_id = s.id
                        order by r.created_at desc nulls last, r.id desc
                        limit 1
                  ) ai on true
                 where 1 = 1
                """.formatted(suspiciousOperationsTable, aiReviewsTable));

        if (StringUtils.hasText(dateFrom)) {
            sql.append(" and cast(coalesce(s.p_date_insert, s.changedate, s.p_mess_date) as date) >= cast(? as date)");
            params.add(dateFrom.trim());
        }
        if (StringUtils.hasText(dateTo)) {
            sql.append(" and cast(coalesce(s.p_date_insert, s.changedate, s.p_mess_date) as date) <= cast(? as date)");
            params.add(dateTo.trim());
        }
        if (StringUtils.hasText(scenarioCode)) {
            sql.append("""
                     and (
                         cast(s.p_suspicioustypecode as text) = ?
                         or cast(s.p_criteriafirst as text) = ?
                         or cast(s.p_criteriasecond as text) = ?
                         or cast(s.p_criteriathird as text) = ?
                     )
                    """);
            String value = scenarioCode.trim();
            params.add(value);
            params.add(value);
            params.add(value);
            params.add(value);
        }
        if (StringUtils.hasText(status)) {
            sql.append(" and cast(s.").append(suspiciousKfmStatusColumn).append(" as text) = ?");
            params.add(status.trim());
        }
        if (StringUtils.hasText(client)) {
            sql.append("""
                     and exists (
                         select 1
                           from %s m
                          where m.p_suspiciousoperationid = s.id
                            and (
                                lower(coalesce(m.p_clientid, '')) like ?
                                or lower(coalesce(m.p_bsclientid, '')) like ?
                                or lower(coalesce(m.p_name, '')) like ?
                                or lower(coalesce(cast(m.client_card_id as text), '')) = ?
                            )
                     )
                    """.formatted(suspiciousMembersTable));
            String normalized = client.trim().toLowerCase(Locale.ROOT);
            String like = "%" + normalized + "%";
            params.add(like);
            params.add(like);
            params.add(like);
            params.add(normalized);
        }
        if (StringUtils.hasText(operationId)) {
            sql.append("""
                     and (
                         lower(coalesce(s.p_bankoperationid, '')) = ?
                         or lower(coalesce(cast(s.p_offlineoperationid as text), '')) = ?
                         or lower(coalesce(cast(s.id as text), '')) = ?
                     )
                    """);
            String value = operationId.trim().toLowerCase(Locale.ROOT);
            params.add(value);
            params.add(value);
            params.add(value);
        }

        sql.append(" order by coalesce(s.p_date_insert, s.changedate, s.p_mess_date) desc nulls last, s.id desc limit 500");
        return query(sql.toString(), params.toArray());
    }

    public Optional<Map<String, Object>> findSuspiciousOperation(Object suspiciousOperationId) {
        return queryOne("""
                select s.*,
                       coalesce(s.p_date_insert, s.changedate, s.p_mess_date) as detected_at
                  from %s s
                 where s.id = ?
                """.formatted(suspiciousOperationsTable), suspiciousOperationId);
    }

    public List<Map<String, Object>> findSuspiciousMembers(Object suspiciousOperationId) {
        return query("""
                select *
                  from %s
                 where p_suspiciousoperationid = ?
                 order by p_clientrole, id
                """.formatted(suspiciousMembersTable), suspiciousOperationId);
    }

    public List<Map<String, Object>> findAiReviews(Object suspiciousOperationId) {
        return query("""
                select *
                  from %s
                 where suspicious_operation_id = ?
                 order by created_at desc nulls last, id desc
                """.formatted(aiReviewsTable), suspiciousOperationId);
    }

    public int updateSuspiciousKfmStatus(Object suspiciousOperationId, int status) {
        return update("""
                update %s
                   set %s = ?,
                       p_date_update = now(),
                       changedate = now()
                 where id = ?
                """.formatted(suspiciousOperationsTable, suspiciousKfmStatusColumn), status, suspiciousOperationId);
    }

    public List<Map<String, Object>> findOperationsByClientKey(String clientKey, int limit) {
        String exact = clientKey == null ? "" : clientKey.trim().toLowerCase(Locale.ROOT);
        String like = "%" + exact + "%";
        return query("""
                select o.*
                  from %s o
                  join %s m on m.operation_id = o.id
                  left join %s c on c.id = m.client_card_id
                 where lower(coalesce(cast(m.client_card_id as text), '')) = ?
                    or lower(coalesce(m.clientid, '')) = ?
                    or lower(coalesce(m.bsclientid, '')) = ?
                    or lower(coalesce(m.account, '')) = ?
                    or lower(coalesce(m.name, '')) like ?
                    or lower(coalesce(cast(c.id as text), '')) = ?
                    or lower(coalesce(c.idn, '')) = ?
                    or lower(coalesce(c.aml_idn, '')) = ?
                    or lower(coalesce(c.full_name, '')) like ?
                 order by coalesce(o.operationdatetime, o.date_insert, o.changedate), o.id
                 limit ?
                """.formatted(operationsTable, membersTable, clientsTable),
                exact, exact, exact, exact, like, exact, exact, exact, like, limit);
    }

    public List<Map<String, Object>> findOperationsByParticipantIdentifiers(List<String> identifiers, int limit) {
        List<String> normalized = identifiers.stream()
                .filter(StringUtils::hasText)
                .map(value -> value.trim().toLowerCase(Locale.ROOT))
                .distinct()
                .limit(80)
                .toList();
        if (normalized.isEmpty()) {
            return List.of();
        }

        String placeholders = normalized.stream().map(ignored -> "?").collect(Collectors.joining(", "));
        List<Object> params = new ArrayList<>();
        for (int index = 0; index < 8; index++) {
            params.addAll(normalized);
        }
        params.add(limit);

        return query("""
                select o.*
                  from %s o
                  join %s m on m.operation_id = o.id
                  left join %s c on c.id = m.client_card_id
                 where lower(coalesce(cast(m.client_card_id as text), '')) in (%s)
                    or lower(coalesce(m.clientid, '')) in (%s)
                    or lower(coalesce(m.bsclientid, '')) in (%s)
                    or lower(coalesce(m.name, '')) in (%s)
                    or lower(coalesce(cast(c.id as text), '')) in (%s)
                    or lower(coalesce(c.idn, '')) in (%s)
                    or lower(coalesce(c.aml_idn, '')) in (%s)
                    or lower(coalesce(c.full_name, '')) in (%s)
                 order by coalesce(o.operationdatetime, o.date_insert, o.changedate), o.id
                 limit ?
                """.formatted(
                        operationsTable,
                        membersTable,
                        clientsTable,
                        placeholders,
                        placeholders,
                        placeholders,
                        placeholders,
                        placeholders,
                        placeholders,
                        placeholders,
                        placeholders
                ),
                params.toArray());
    }

    public List<Map<String, Object>> findMembersForOperations(List<Object> operationIds) {
        List<Object> ids = operationIds.stream()
                .filter(value -> value != null && !String.valueOf(value).isBlank())
                .distinct()
                .toList();
        if (ids.isEmpty()) {
            return List.of();
        }

        String placeholders = ids.stream().map(ignored -> "?").collect(Collectors.joining(", "));
        return query("""
                select *
                  from %s
                 where operation_id in (%s)
                 order by operation_id, clientrole, id
                """.formatted(membersTable, placeholders), ids.toArray());
    }

    private Optional<Map<String, Object>> queryOne(String sql, Object... params) {
        List<Map<String, Object>> rows = query(sql, params);
        return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
    }

    private List<Map<String, Object>> query(String sql, Object... params) {
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            for (int i = 0; i < params.length; i++) {
                statement.setObject(i + 1, params[i]);
            }
            try (ResultSet resultSet = statement.executeQuery()) {
                return mapRows(resultSet);
            }
        } catch (SQLException exception) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Ошибка выполнения SQL: " + sql,
                    exception
            );
        }
    }

    private int update(String sql, Object... params) {
        try (Connection connection = openConnection();
             PreparedStatement statement = connection.prepareStatement(sql)) {
            for (int i = 0; i < params.length; i++) {
                statement.setObject(i + 1, params[i]);
            }
            return statement.executeUpdate();
        } catch (SQLException exception) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Ошибка выполнения SQL: " + sql,
                    exception
            );
        }
    }

    private Connection openConnection() {
        if (!StringUtils.hasText(url)) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Не настроен spring.datasource.url. Данные не генерируются на фронте: укажите подключение к БД в application.properties."
            );
        }
        try {
            if (StringUtils.hasText(driverClassName)) {
                Class.forName(driverClassName);
            }
            if (StringUtils.hasText(username) || StringUtils.hasText(password)) {
                return DriverManager.getConnection(url, username, password);
            }
            return DriverManager.getConnection(url);
        } catch (ClassNotFoundException exception) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "JDBC-драйвер не найден: " + driverClassName,
                    exception
            );
        } catch (SQLException exception) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Не удалось подключиться к БД через spring.datasource.url.",
                    exception
            );
        }
    }

    private List<Map<String, Object>> mapRows(ResultSet resultSet) throws SQLException {
        ResultSetMetaData metaData = resultSet.getMetaData();
        int columnCount = metaData.getColumnCount();
        List<Map<String, Object>> rows = new ArrayList<>();
        while (resultSet.next()) {
            Map<String, Object> row = new LinkedHashMap<>();
            for (int column = 1; column <= columnCount; column++) {
                String key = metaData.getColumnLabel(column).toLowerCase(Locale.ROOT);
                row.put(key, normalizeValue(resultSet.getObject(column)));
            }
            rows.add(row);
        }
        return rows;
    }

    private Object normalizeValue(Object value) {
        if (value instanceof Timestamp timestamp) {
            return timestamp.toLocalDateTime().format(DATE_TIME_FORMAT);
        }
        if (value instanceof Date date) {
            return date.toLocalDate().toString();
        }
        if (value instanceof BigDecimal decimal) {
            return decimal.stripTrailingZeros();
        }
        return value;
    }

    private String requireSafeTableName(String tableName) {
        if (!StringUtils.hasText(tableName) || !tableName.matches("[A-Za-z0-9_\\.]+")) {
            throw new IllegalArgumentException("Некорректное имя таблицы: " + tableName);
        }
        return tableName;
    }

    private String requireSafeColumnName(String columnName) {
        if (!StringUtils.hasText(columnName) || !columnName.matches("[A-Za-z0-9_]+")) {
            throw new IllegalArgumentException("Некорректное имя колонки: " + columnName);
        }
        return columnName;
    }
}
