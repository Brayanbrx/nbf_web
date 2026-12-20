package bo.saludplena.imports;

import bo.saludplena.audit.AuditService;
import bo.saludplena.brands.BrandDirectory;
import bo.saludplena.catalog.CatalogImport;
import bo.saludplena.catalog.CatalogImport.PhotoTarget;
import bo.saludplena.imports.ImportJobs.Kind;
import bo.saludplena.media.MediaPurpose;
import bo.saludplena.media.MediaService;
import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.security.PrincipalType;
import bo.saludplena.shared.web.ApiException;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/** Fotos en ZIP, nombradas con el código del producto: {@code MM-001.jpg}, {@code MM-001-2.jpg}. */
@Service
class PhotoImportService {

    /** @param position 1 es la principal */
    record PhotoRow(int number, String fileName, UUID productId, String productName, Integer position, String action,
            String reason, String result, String failure) {
    }

    record PhotoImport(UUID id, String status, Instant expiresAt, int ready, int errors, int applied, int failed,
            int pending, List<PhotoRow> files) {
    }

    private record Match(String entry, PhotoTarget target, int position, String error) {
    }

    private record Next(int number, String entry, UUID productId, int position) {
    }

    private static final Pattern NUMBERED = Pattern.compile("(.+)-([0-9]{1,2})");
    /** El ZIP se borra al terminar; su huella no sirve para nada. */
    private static final String NO_CHECKSUM = "0".repeat(64);

    private final JdbcClient jdbc;
    private final ImportJobs jobs;
    private final PhotoArchive archive;
    private final CatalogImport catalog;
    private final BrandDirectory brands;
    private final MediaService media;
    private final AuditService audit;
    private final TransactionTemplate transaction;

    PhotoImportService(JdbcClient jdbc, ImportJobs jobs, PhotoArchive archive, CatalogImport catalog,
            BrandDirectory brands, MediaService media, AuditService audit, TransactionTemplate transaction) {
        this.jdbc = jdbc;
        this.jobs = jobs;
        this.archive = archive;
        this.catalog = catalog;
        this.brands = brands;
        this.media = media;
        this.audit = audit;
        this.transaction = transaction;
    }

    PhotoImport prepare(UUID brandId, MultipartFile file) {
        if (brands.find(brandId).isEmpty()) {
            throw ApiException.invalidField("brandId", "La marca no existe.");
        }
        UUID id = UUID.randomUUID();
        List<String> entries = archive.store(id, file);
        boolean saved = false;
        try {
            List<Match> matches = match(entries, catalog.photoTargets(brandId));
            transaction.executeWithoutResult(status -> insert(id, brandId, matches));
            saved = true;
        } finally {
            if (!saved) {
                archive.delete(id);
            }
        }
        return view(id);
    }

    private static List<Match> match(List<String> entries, Map<String, PhotoTarget> targets) {
        List<Match> matches = new ArrayList<>();
        Set<String> taken = new HashSet<>();
        for (String entry : entries) {
            String base = PhotoArchive.baseName(entry);
            if (!PhotoArchive.isImage(base)) {
                matches.add(new Match(entry, null, 0, "No es una foto JPG, PNG o WebP."));
                continue;
            }
            String code = base.substring(0, base.lastIndexOf('.')).strip().toUpperCase(Locale.ROOT);
            PhotoTarget target = targets.get(code);
            int position = 1;
            Matcher numbered = NUMBERED.matcher(code);
            // «MM-001-2» puede ser un código completo: ese gana.
            if (target == null && numbered.matches()) {
                target = targets.get(numbered.group(1).strip());
                position = Integer.parseInt(numbered.group(2));
            }
            String error = null;
            if (target == null) {
                error = "Ningún producto de la marca tiene ese código.";
            } else if (position < 1 || position > CatalogImport.MAX_PHOTOS) {
                error = "Cada producto admite %d fotos.".formatted(CatalogImport.MAX_PHOTOS);
            } else if (!taken.add(target.id() + "/" + position)) {
                error = "Otro archivo del ZIP ocupa el mismo lugar.";
            }
            matches.add(new Match(entry, target, position, error));
        }
        // La 1 antes que la 2: así cada una queda en su lugar.
        matches.sort(Comparator.comparing((Match m) -> m.target() == null ? "" : m.target().name())
                .thenComparing(m -> m.target() == null ? "" : m.target().id().toString())
                .thenComparingInt(Match::position));
        return matches;
    }

    private void insert(UUID id, UUID brandId, List<Match> matches) {
        jdbc.sql("INSERT INTO import_jobs (id, created_by, checksum, kind, brand_id) VALUES (?, ?, ?, 'PHOTOS', ?)")
                .params(id, CurrentPrincipal.requireId(PrincipalType.ADMIN), NO_CHECKSUM, brandId).update();
        int number = 0;
        int errors = 0;
        for (Match m : matches) {
            boolean replaces = m.target() != null && m.position() <= m.target().photos();
            String place = m.position() == 1 ? "la foto principal" : "la foto " + m.position();
            errors += m.error() == null ? 0 : 1;
            Map<String, Object> row = new HashMap<>();
            row.put("job", id);
            row.put("number", ++number);
            row.put("entry", m.entry());
            row.put("product", m.target() == null ? null : m.target().id());
            row.put("name", m.target() == null ? null : m.target().name());
            row.put("position", m.target() == null ? null : m.position());
            row.put("action", m.error() != null ? "ERROR" : replaces ? "REPLACE" : "ADD");
            row.put("reason", m.error() != null ? m.error() : (replaces ? "Reemplaza " : "Agrega ") + place + ".");
            jdbc.sql("""
                    INSERT INTO import_photos (job_id, file_number, entry_name, product_id, product_name, position,
                                               action, reason)
                    VALUES (:job, :number, :entry, CAST(:product AS uuid), CAST(:name AS text),
                            CAST(:position AS integer), :action, :reason)
                    """).params(row).update();
        }
        audit.record("import.previewed", "import", id,
                Map.of("kind", "PHOTOS", "rows", matches.size(), "errors", errors));
    }

    /** Igual que con el Excel: trabaja unos segundos y devuelve el avance. */
    PhotoImport confirm(UUID id) {
        jobs.start(id, Kind.PHOTOS);
        ImportJobs.work(() -> applyNext(id));
        jobs.finishIfDone(id, Kind.PHOTOS);
        PhotoImport result = view(id);
        if (result.status().equals("DONE")) {
            archive.delete(id);
        }
        return result;
    }

    private boolean applyNext(UUID id) {
        Next next = jdbc.sql("""
                SELECT file_number, entry_name, product_id, position FROM import_photos
                WHERE job_id = ? AND result IS NULL AND action <> 'ERROR' ORDER BY file_number LIMIT 1
                """).param(id).query((rs, n) -> new Next(rs.getInt(1), rs.getString(2),
                rs.getObject(3, UUID.class), rs.getInt(4))).optional().orElse(null);
        if (next == null) {
            return false;
        }
        try {
            // Crear las variantes tarda: se hace antes de bloquear nada.
            UUID image = upload(id, next.entry());
            transaction.executeWithoutResult(status -> {
                int mine = jdbc.sql("""
                        UPDATE import_photos SET result = 'APPLIED'
                        WHERE job_id = ? AND file_number = ? AND result IS NULL
                        """).params(id, next.number()).update();
                if (mine == 1) {
                    catalog.putPhoto(next.productId(), next.position(), image);
                }
            });
        } catch (RuntimeException ex) {
            jdbc.sql("""
                    UPDATE import_photos SET result = 'FAILED', failure = ?
                    WHERE job_id = ? AND file_number = ? AND result IS NULL
                    """).params(ImportJobs.reason(ex), id, next.number()).update();
        }
        return true;
    }

    private UUID upload(UUID id, String entry) {
        Path file = archive.extract(id, entry);
        try {
            return media.upload(MediaPurpose.PRODUCT, PhotoArchive.baseName(entry), file).id();
        } finally {
            try {
                Files.deleteIfExists(file);
            } catch (IOException ex) {
                throw new UncheckedIOException(ex);
            }
        }
    }

    PhotoImport view(UUID id) {
        var job = jobs.require(id, Kind.PHOTOS);
        List<PhotoRow> files = jdbc.sql("""
                SELECT file_number, entry_name, product_id, product_name, position, action, reason, result, failure
                FROM import_photos WHERE job_id = ? ORDER BY file_number
                """).param(id).query((rs, n) -> new PhotoRow(rs.getInt(1), PhotoArchive.baseName(rs.getString(2)),
                rs.getObject(3, UUID.class), rs.getString(4), rs.getObject(5, Integer.class), rs.getString(6),
                rs.getString(7), rs.getString(8), rs.getString(9))).list();
        int errors = count(files, f -> f.action().equals("ERROR"));
        int applied = count(files, f -> "APPLIED".equals(f.result()));
        int failed = count(files, f -> "FAILED".equals(f.result()));
        int ready = files.size() - errors;
        return new PhotoImport(id, job.status(), job.expiresAt(), ready, errors, applied, failed,
                ready - applied - failed, files);
    }

    private static int count(List<PhotoRow> files, Predicate<PhotoRow> filter) {
        return (int) files.stream().filter(filter).count();
    }

    @Scheduled(fixedDelay = 3600000, initialDelay = 90000)
    void deleteLeftovers() {
        archive.deleteLeftovers();
    }
}
