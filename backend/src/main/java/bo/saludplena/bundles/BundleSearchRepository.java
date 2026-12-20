package bo.saludplena.bundles;

import bo.saludplena.catalog.PublicationStatus;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Búsqueda del panel por nombre o código, sin distinguir tildes ni mayúsculas. */
@Repository
class BundleSearchRepository {

    private static final String FILTER = """
             FROM bundles b
            WHERE (:status = '' OR b.publication_status = :status)
              AND position(search_normalize(:q) IN search_normalize(b.name || ' ' || b.sku)) > 0
            """;

    private final JdbcClient jdbc;

    BundleSearchRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<UUID> find(String query, PublicationStatus status, int page, int size) {
        return jdbc.sql("SELECT b.id" + FILTER + " ORDER BY search_normalize(b.name), b.id LIMIT :size OFFSET :offset")
                .param("q", query).param("status", text(status))
                .param("size", size).param("offset", (long) page * size)
                .query(UUID.class).list();
    }

    long count(String query, PublicationStatus status) {
        return jdbc.sql("SELECT count(*)" + FILTER).param("q", query).param("status", text(status))
                .query(Long.class).single();
    }

    private static String text(PublicationStatus status) {
        return status == null ? "" : status.name();
    }
}
