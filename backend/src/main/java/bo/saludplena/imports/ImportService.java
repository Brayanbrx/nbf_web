package bo.saludplena.imports;

import bo.saludplena.audit.AuditService;
import bo.saludplena.catalog.CatalogImport;
import bo.saludplena.imports.ImportJobs.Kind;
import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.security.PrincipalType;
import bo.saludplena.shared.web.PageResponse;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** Importación de productos desde Excel: se revisa, se confirma y se guarda fila por fila. */
@Service
class ImportService {

    /**
     * @param result  {@code null} hasta que la fila se procesa
     * @param failure motivo por el que no se pudo guardar después de confirmar
     */
    record ImportRow(int number, String action, String brand, String sku, String name,
            String currency, String basePrice, String price, String reason, String result, String failure) {
    }

    record ImportSummary(UUID id, String status, Instant expiresAt, int creates, int updates, int unchanged,
            int errors, int applied, int failed, int pending) {
    }

    record ImportPreview(ImportSummary summary, PageResponse<ImportRow> rows) {
    }

    private final JdbcTemplate jdbc;
    private final ImportJobs jobs;
    private final ImportValidation validation;
    private final CatalogImport catalog;
    private final JsonMapper json;
    private final AuditService audit;
    private final TransactionTemplate transaction;

    ImportService(JdbcTemplate jdbc, ImportJobs jobs, ImportValidation validation, CatalogImport catalog,
            JsonMapper json, AuditService audit, TransactionTemplate transaction) {
        this.jdbc = jdbc;
        this.jobs = jobs;
        this.validation = validation;
        this.catalog = catalog;
        this.json = json;
        this.audit = audit;
        this.transaction = transaction;
    }

    @Transactional(isolation = Isolation.REPEATABLE_READ)
    public ImportSummary prepare(WorkbookReader.Upload upload) {
        UUID job = UUID.randomUUID();
        var rows = validation.review(upload.lines());
        jdbc.update("INSERT INTO import_jobs(id, created_by, checksum) VALUES (?, ?, ?)",
                job, CurrentPrincipal.requireId(PrincipalType.ADMIN), upload.checksum());
        jdbc.batchUpdate("""
                INSERT INTO import_rows(job_id, row_number, action, brand, sku, name, currency, base_price,
                    price, reason, source, product_id, product_version)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CAST(? AS jsonb), ?, ?)
                """, rows, 100, (ps, row) -> {
            ps.setObject(1, job);
            ps.setInt(2, row.source().number());
            ps.setString(3, row.action());
            ps.setString(4, row.source().cells().get(0));
            ps.setString(5, row.source().cells().get(1));
            ps.setString(6, row.name());
            ps.setString(7, row.currency());
            ps.setBigDecimal(8, row.base());
            ps.setBigDecimal(9, row.price());
            ps.setString(10, row.reason());
            ps.setString(11, json.writeValueAsString(row.source().cells()));
            ps.setObject(12, row.previous() == null ? null : row.previous().id());
            ps.setObject(13, row.previous() == null ? null : row.previous().version());
        });
        var summary = summary(job);
        audit.record("import.previewed", "import", job, Map.of("rows", rows.size(), "errors", summary.errors()));
        return summary;
    }

    /**
     * Guarda las filas correctas durante unos segundos y devuelve el avance. Se llama hasta que no quede
     * ninguna pendiente; repetirla nunca guarda una fila dos veces.
     */
    ImportSummary confirm(UUID id) {
        jobs.start(id, Kind.EXCEL);
        ImportJobs.work(() -> applyNext(id));
        jobs.finishIfDone(id, Kind.EXCEL);
        return summary(id);
    }

    private boolean applyNext(UUID id) {
        AtomicInteger current = new AtomicInteger();
        try {
            // El producto y el resultado de su fila se guardan juntos, o ninguno.
            return Boolean.TRUE.equals(transaction.execute(status -> {
                // Una petición a la vez por archivo: dos filas parecidas no compiten por la misma dirección.
                jdbc.queryForList("SELECT 1 FROM import_jobs WHERE id = ? FOR UPDATE", id);
                var row = jdbc.query("""
                        SELECT row_number, source, product_id, product_version, name, base_price, price
                        FROM import_rows
                        WHERE job_id = ? AND result IS NULL AND action IN ('CREATE', 'UPDATE')
                        ORDER BY row_number LIMIT 1
                        """, (rs, n) -> {
                    current.set(rs.getInt("row_number"));
                    List<String> cells = json.readValue(rs.getString("source"), new TypeReference<List<String>>() {
                    });
                    return ImportValidation.toRow(cells, rs.getObject("product_id", UUID.class),
                            rs.getObject("product_version", Integer.class), rs.getString("name"),
                            rs.getBigDecimal("base_price"), rs.getBigDecimal("price"));
                }, id).stream().findFirst();
                row.ifPresent(value -> {
                    catalog.apply(value);
                    jdbc.update("UPDATE import_rows SET result = 'APPLIED' WHERE job_id = ? AND row_number = ?",
                            id, current.get());
                });
                return row.isPresent();
            }));
        } catch (RuntimeException ex) {
            if (current.get() == 0) {
                throw ex;
            }
            jdbc.update("""
                    UPDATE import_rows SET result = 'FAILED', failure = ?
                    WHERE job_id = ? AND row_number = ? AND result IS NULL
                    """, ImportJobs.reason(ex), id, current.get());
            return true;
        }
    }

    private ImportSummary summary(UUID id) {
        var job = jobs.require(id, Kind.EXCEL);
        return jdbc.queryForObject("""
                SELECT count(*) FILTER (WHERE action = 'CREATE'), count(*) FILTER (WHERE action = 'UPDATE'),
                       count(*) FILTER (WHERE action = 'UNCHANGED'), count(*) FILTER (WHERE action = 'ERROR'),
                       count(*) FILTER (WHERE result = 'APPLIED'), count(*) FILTER (WHERE result = 'FAILED')
                FROM import_rows WHERE job_id = ?
                """, (rs, n) -> new ImportSummary(id, job.status(), job.expiresAt(), rs.getInt(1), rs.getInt(2),
                rs.getInt(3), rs.getInt(4), rs.getInt(5), rs.getInt(6),
                rs.getInt(1) + rs.getInt(2) - rs.getInt(5) - rs.getInt(6)), id);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ImportPreview preview(UUID id, int page, int size, boolean errorsOnly) {
        var counts = summary(id);
        int limit = PageResponse.clampSize(size);
        int index = PageResponse.clampPage(page);
        int total = errorsOnly ? counts.errors() + counts.failed()
                : counts.errors() + counts.creates() + counts.updates() + counts.unchanged();
        return new ImportPreview(counts, new PageResponse<>(rows(id, errorsOnly, limit, (long) index * limit), index,
                limit, total));
    }

    /** Filas que no entraron: las rechazadas al revisar y las que fallaron al guardar. */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<ImportRow> errors(UUID id) {
        var counts = summary(id);
        return rows(id, true, counts.errors() + counts.failed(), 0);
    }

    private List<ImportRow> rows(UUID id, boolean errorsOnly, int limit, long offset) {
        return jdbc.query("""
                SELECT row_number, action, brand, sku, name, currency, base_price, price, reason, result, failure
                FROM import_rows WHERE job_id = ? AND (NOT ? OR action = 'ERROR' OR result = 'FAILED')
                ORDER BY row_number LIMIT ? OFFSET ?
                """, (rs, n) -> new ImportRow(rs.getInt(1), rs.getString(2), rs.getString(3), rs.getString(4),
                        rs.getString(5), rs.getString(6), rs.getString(7), rs.getString(8), rs.getString(9),
                        rs.getString(10), rs.getString(11)),
                id, errorsOnly, limit, offset);
    }

    @Scheduled(fixedDelay = 3600000, initialDelay = 60000)
    public void purge() {
        jdbc.update("DELETE FROM import_jobs WHERE expires_at <= now()");
    }
}
