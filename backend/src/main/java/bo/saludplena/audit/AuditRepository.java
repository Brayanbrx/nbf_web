package bo.saludplena.audit;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

@Repository
class AuditRepository {

    private static final String FILTER = """
             WHERE (CAST(:action AS text) IS NULL OR starts_with(action, :action))
               AND (CAST(:resourceType AS text) IS NULL OR resource_type = :resourceType)
            """;

    private final JdbcClient jdbc;
    private final JsonMapper json;

    AuditRepository(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    void insert(String actorType, UUID actorId, String actorLabel, String action, String resourceType,
            String resourceId, Map<String, ?> changes, String requestId) {
        jdbc.sql("""
                INSERT INTO audit_logs
                    (actor_type, actor_id, actor_label, action, resource_type, resource_id, changes, request_id)
                VALUES (:actorType, :actorId, :actorLabel, :action, :resourceType, :resourceId,
                        CAST(:changes AS jsonb), :requestId)
                """)
                .param("actorType", actorType)
                .param("actorId", actorId)
                .param("actorLabel", actorLabel)
                .param("action", action)
                .param("resourceType", resourceType)
                .param("resourceId", resourceId)
                .param("changes", json.writeValueAsString(changes))
                .param("requestId", requestId)
                .update();
    }

    List<AuditEntry> find(String action, String resourceType, int page, int size) {
        return jdbc.sql("SELECT * FROM audit_logs" + FILTER
                        + " ORDER BY occurred_at DESC, id DESC LIMIT :size OFFSET :offset")
                .param("action", action)
                .param("resourceType", resourceType)
                .param("size", size)
                .param("offset", (long) page * size)
                .query(this::map)
                .list();
    }

    long count(String action, String resourceType) {
        return jdbc.sql("SELECT count(*) FROM audit_logs" + FILTER)
                .param("action", action)
                .param("resourceType", resourceType)
                .query(Long.class)
                .single();
    }

    private AuditEntry map(ResultSet rs, int row) throws SQLException {
        return new AuditEntry(
                rs.getLong("id"),
                rs.getObject("occurred_at", OffsetDateTime.class).toInstant(),
                rs.getString("actor_type"),
                rs.getObject("actor_id", UUID.class),
                rs.getString("actor_label"),
                rs.getString("action"),
                rs.getString("resource_type"),
                rs.getString("resource_id"),
                json.readValue(rs.getString("changes"), new TypeReference<Map<String, Object>>() { }),
                rs.getString("request_id"));
    }
}
