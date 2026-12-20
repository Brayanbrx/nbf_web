package bo.saludplena.imports;

import bo.saludplena.audit.AuditService;
import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.security.PrincipalType;
import bo.saludplena.shared.web.ApiException;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.function.BooleanSupplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Lo común a los dos tipos de importación: de quién es, en qué etapa está y cómo avanza. */
@Component
class ImportJobs {

    enum Kind {
        EXCEL("import_rows"),
        PHOTOS("import_photos");

        private final String table;

        Kind(String table) {
            this.table = table;
        }
    }

    record Job(Instant expiresAt, String status) {
    }

    private static final Logger log = LoggerFactory.getLogger(ImportJobs.class);
    /** Cada petición trabaja un rato y devuelve el avance: ninguna se queda esperando a una carga grande. */
    private static final Duration TURN = Duration.ofSeconds(8);

    private final JdbcClient jdbc;
    private final AuditService audit;

    ImportJobs(JdbcClient jdbc, AuditService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    /** Cada importación la ve solo quien la preparó. */
    Job require(UUID id, Kind kind) {
        return jdbc.sql("""
                SELECT expires_at, status FROM import_jobs
                WHERE id = ? AND kind = ? AND created_by = ? AND expires_at > now()
                """).params(id, kind.name(), CurrentPrincipal.requireId(PrincipalType.ADMIN))
                .query((rs, row) -> new Job(rs.getTimestamp(1).toInstant(), rs.getString(2))).optional()
                .orElseThrow(ApiException::notFound);
    }

    /** Desde aquí se guarda en el catálogo. El informe queda disponible una semana. */
    @Transactional
    public void start(UUID id, Kind kind) {
        if (require(id, kind).status().equals("PREVIEW")) {
            jdbc.sql("""
                    UPDATE import_jobs SET status = 'APPLYING', expires_at = now() + interval '7 days'
                    WHERE id = ? AND status = 'PREVIEW'
                    """).param(id).update();
        }
    }

    /** @param next guarda un elemento en su propia transacción; {@code false} si no queda ninguno */
    static void work(BooleanSupplier next) {
        Instant end = Instant.now().plus(TURN);
        boolean more = true;
        while (more && Instant.now().isBefore(end)) {
            more = next.getAsBoolean();
        }
    }

    @Transactional
    public void finishIfDone(UUID id, Kind kind) {
        int finished = jdbc.sql("UPDATE import_jobs SET status = 'DONE' WHERE id = ? AND status = 'APPLYING'"
                + " AND NOT EXISTS (SELECT 1 FROM " + kind.table
                + " WHERE job_id = ? AND result IS NULL AND action NOT IN ('ERROR', 'UNCHANGED'))")
                .params(id, id).update();
        if (finished == 1) {
            var totals = jdbc.sql("SELECT count(*) FILTER (WHERE result = 'APPLIED') AS applied,"
                    + " count(*) FILTER (WHERE result = 'FAILED') AS failed FROM " + kind.table + " WHERE job_id = ?")
                    .param(id).query().singleRow();
            audit.record("import.confirmed", "import", id, Map.of("kind", kind.name(),
                    "applied", totals.get("applied"), "failed", totals.get("failed")));
        }
    }

    /** Motivo que verá la persona. Un fallo que no es del archivo se registra y no detiene el resto. */
    static String reason(RuntimeException ex) {
        if (ex instanceof ApiException api) {
            return api.fieldErrors().isEmpty() ? api.getMessage()
                    : String.join(" ", api.fieldErrors().stream().map(e -> e.get("message")).toList());
        }
        if (ex instanceof OptimisticLockingFailureException || ex instanceof DataIntegrityViolationException) {
            return "Alguien cambió este producto al mismo tiempo. Vuelve a subirlo.";
        }
        log.error("Error no controlado al importar", ex);
        return "Ocurrió un error interno. Vuelve a subirlo.";
    }
}
