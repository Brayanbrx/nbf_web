package bo.saludplena.audit;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/** Operación auditada, tal como se muestra en el panel. */
public record AuditEntry(
        long id,
        Instant occurredAt,
        String actorType,
        UUID actorId,
        String actorLabel,
        String action,
        String resourceType,
        String resourceId,
        Map<String, Object> changes,
        String requestId) {
}
