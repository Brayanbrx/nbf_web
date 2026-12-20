package bo.saludplena.backups;

import bo.saludplena.audit.AuditService;
import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.security.SessionPrincipal;
import bo.saludplena.shared.web.ApiException;
import bo.saludplena.shared.web.PageResponse;
import bo.saludplena.users.Reauthentication;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalTime;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Registra solicitudes y muestra su estado. El servicio {@code ops} crea los archivos, y quien opera el
 * servidor restaura: aquí no hay acceso a Docker, a comandos ni a cambiar la estructura de la base.
 */
@Service
class BackupService {

    /**
     * @param status el de la base, o {@code DELETING} si se pidió eliminarlo y ops todavía no lo borró
     * @param notice motivo del fallo o, si está listo, lo que le falta
     */
    record Backup(UUID id, String origin, String status, String requestedBy, Instant requestedAt, Instant finishedAt,
            String fileName, Long sizeBytes, String checksum, Integer schemaVersion, String appVersion, String notice,
            Instant copiedAt) {
    }

    record RestoreRequest(UUID id, UUID backupId, String fileName, Instant backupDate, String requestedBy,
            Instant requestedAt) {
    }

    /**
     * @param workerOnline el servicio que crea los respaldos dio señal hace poco
     * @param newestId     el más nuevo de los que están listos: no se puede eliminar
     */
    record Overview(PageResponse<Backup> backups, boolean workerOnline, UUID newestId, RestoreRequest restoreRequest) {
    }

    record Schedule(boolean dailyEnabled, LocalTime dailyAt, int keepDaily, int keepWeekly, int keepDays,
            int version) {
    }

    record Download(String fileName, Path file) {
    }

    private final JdbcClient jdbc;
    private final AuditService audit;
    private final Reauthentication reauthentication;
    private final Path directory;

    BackupService(JdbcClient jdbc, AuditService audit, Reauthentication reauthentication,
            @Value("${saludplena.backups.dir}") Path directory) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.reauthentication = reauthentication;
        this.directory = directory;
    }

    @Transactional(readOnly = true)
    public Overview overview(int page, int size) {
        int index = PageResponse.clampPage(page);
        int limit = PageResponse.clampSize(size);
        var items = jdbc.sql("SELECT * FROM backups WHERE status <> 'DELETED' ORDER BY requested_at DESC, id"
                + " LIMIT ? OFFSET ?").params(limit, (long) index * limit).query(BackupService::backup).list();
        long total = jdbc.sql("SELECT count(*) FROM backups WHERE status <> 'DELETED'").query(Long.class).single();
        // Mientras crea uno grande no da señal: entonces lo dice el propio respaldo en curso.
        boolean online = jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM backup_worker WHERE seen_at > now() - interval '2 minutes')
                    OR EXISTS (SELECT 1 FROM backups WHERE status = 'RUNNING')
                """).query(Boolean.class).single();
        return new Overview(new PageResponse<>(items, index, limit, total), online, newestId(), openRequest());
    }

    @Transactional
    public Backup request() {
        String label = label();
        var created = jdbc.sql("""
                INSERT INTO backups (origin, requested_by) VALUES ('MANUAL', ?) ON CONFLICT DO NOTHING RETURNING *
                """).param(label).query(BackupService::backup).optional()
                .orElseThrow(() -> ApiException.conflict("BACKUP_IN_PROGRESS", "Ya se está creando un respaldo."));
        audit.record("backup.requested", "backup", created.id(), Map.of());
        return created;
    }

    /** Queda en auditoría quién lo descargó: contiene los datos de los clientes. */
    @Transactional
    public Download download(UUID id) {
        Backup backup = ready(id);
        Path file = directory.resolve(backup.fileName());
        if (!Files.isReadable(file)) {
            throw new ApiException(HttpStatus.NOT_FOUND, "BACKUP_FILE_MISSING", "El archivo ya no está en el servidor.");
        }
        audit.record("backup.downloaded", "backup", id, Map.of("fileName", backup.fileName()));
        return new Download(backup.fileName(), file);
    }

    /** Solo lo anota: el archivo lo borra ops, que vuelve a comprobar las dos condiciones. */
    @Transactional
    public void delete(UUID id) {
        Backup backup = ready(id);
        if (id.equals(newestId())) {
            throw ApiException.conflict("BACKUP_IS_NEWEST",
                    "El respaldo más nuevo no se puede eliminar. Crea otro primero.");
        }
        RestoreRequest restore = openRequest();
        if (restore != null && id.equals(restore.backupId())) {
            throw ApiException.conflict("BACKUP_IN_RESTORE",
                    "Se pidió restaurar este respaldo. Cancela la restauración antes de eliminarlo.");
        }
        int updated = jdbc.sql("""
                UPDATE backups SET delete_requested_at = now(), delete_requested_by = ?
                WHERE id = ? AND status = 'READY' AND delete_requested_at IS NULL
                """).params(label(), id).update();
        if (updated == 0) {
            throw ApiException.notFound();
        }
        audit.record("backup.delete_requested", "backup", id, Map.of("fileName", backup.fileName()));
    }

    @Transactional(readOnly = true)
    public Schedule schedule() {
        return jdbc.sql("SELECT * FROM backup_settings").query((rs, n) -> new Schedule(rs.getBoolean("daily_enabled"),
                rs.getObject("daily_at", LocalTime.class), rs.getInt("keep_daily"), rs.getInt("keep_weekly"),
                rs.getInt("keep_days"), rs.getInt("version"))).single();
    }

    @Transactional
    public Schedule changeSchedule(Schedule next) {
        Schedule previous = schedule();
        int updated = jdbc.sql("""
                UPDATE backup_settings SET daily_enabled = ?, daily_at = ?, keep_daily = ?, keep_weekly = ?,
                    keep_days = ?, version = version + 1 WHERE version = ?
                """).params(next.dailyEnabled(), next.dailyAt(), next.keepDaily(), next.keepWeekly(), next.keepDays(),
                next.version()).update();
        if (updated == 0) {
            throw ApiException.staleVersion();
        }
        audit.record("backup.schedule_changed", "backup_settings", 1,
                Map.of("from", describe(previous), "to", describe(next)));
        return schedule();
    }

    /** Solo un administrador del sistema, con su contraseña. Aún no cambia nada. */
    @Transactional
    public RestoreRequest requestRestore(UUID backupId, String password) {
        reauthentication.requireSystemAdministrator(password);
        Backup backup = ready(backupId);
        UUID id = jdbc.sql("""
                INSERT INTO restore_requests (backup_id, requested_by) VALUES (?, ?) ON CONFLICT DO NOTHING RETURNING id
                """).params(backupId, label()).query(UUID.class).optional()
                .orElseThrow(() -> ApiException.conflict("RESTORE_ALREADY_REQUESTED",
                        "Ya hay una restauración pedida. Cancélala antes de pedir otra."));
        audit.record("backup.restore_requested", "backup", backupId,
                Map.of("requestId", id, "fileName", backup.fileName()));
        return openRequest();
    }

    @Transactional
    public void cancelRestore(UUID requestId) {
        UUID backupId = jdbc.sql("""
                UPDATE restore_requests SET status = 'CANCELLED', finished_at = now()
                WHERE id = ? AND status = 'REQUESTED' RETURNING backup_id
                """).param(requestId).query(UUID.class).optional().orElseThrow(ApiException::notFound);
        audit.record("backup.restore_cancelled", "backup", backupId, Map.of("requestId", requestId));
    }

    private Backup ready(UUID id) {
        return jdbc.sql("SELECT * FROM backups WHERE id = ? AND status = 'READY' AND delete_requested_at IS NULL")
                .param(id).query(BackupService::backup).optional().orElseThrow(ApiException::notFound);
    }

    private UUID newestId() {
        return jdbc.sql("SELECT id FROM backups WHERE status = 'READY' ORDER BY requested_at DESC LIMIT 1")
                .query(UUID.class).optional().orElse(null);
    }

    private RestoreRequest openRequest() {
        return jdbc.sql("""
                SELECT r.*, b.file_name, b.requested_at AS backup_date
                FROM restore_requests r JOIN backups b ON b.id = r.backup_id WHERE r.status = 'REQUESTED'
                """).query((rs, n) -> new RestoreRequest(rs.getObject("id", UUID.class),
                rs.getObject("backup_id", UUID.class), rs.getString("file_name"), instant(rs, "backup_date"),
                rs.getString("requested_by"), instant(rs, "requested_at"))).optional().orElse(null);
    }

    private static String label() {
        return CurrentPrincipal.get().map(SessionPrincipal::label).orElseThrow();
    }

    private static String describe(Schedule s) {
        return "%s %s, %d/%d/%d".formatted(s.dailyEnabled() ? "on" : "off", s.dailyAt(), s.keepDaily(),
                s.keepWeekly(), s.keepDays());
    }

    private static Backup backup(ResultSet rs, int n) throws SQLException {
        String status = rs.getString("status");
        boolean deleting = status.equals("READY") && rs.getTimestamp("delete_requested_at") != null;
        return new Backup(rs.getObject("id", UUID.class), rs.getString("origin"), deleting ? "DELETING" : status,
                rs.getString("requested_by"), instant(rs, "requested_at"), instant(rs, "finished_at"),
                rs.getString("file_name"), rs.getObject("size_bytes", Long.class), rs.getString("checksum"),
                rs.getObject("schema_version", Integer.class), rs.getString("app_version"), rs.getString("notice"),
                instant(rs, "copied_at"));
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        Timestamp value = rs.getTimestamp(column);
        return value == null ? null : value.toInstant();
    }
}
