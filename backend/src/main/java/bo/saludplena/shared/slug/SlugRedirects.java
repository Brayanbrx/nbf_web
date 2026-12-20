package bo.saludplena.shared.slug;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Rutas antiguas de elementos que ya fueron públicos: siguen llevando al mismo elemento y no se reutilizan. */
@Component
public class SlugRedirects {

    private final JdbcClient jdbc;

    SlugRedirects(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Conserva {@code oldSlug} al cambiarlo por {@code newSlug} (que puede ser uno propio anterior). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void record(String entityType, UUID entityId, String oldSlug, String newSlug) {
        jdbc.sql("DELETE FROM slug_redirects WHERE entity_type = ? AND old_slug = ? AND entity_id = ?")
                .params(entityType, newSlug, entityId).update();
        jdbc.sql("INSERT INTO slug_redirects (entity_type, old_slug, entity_id) VALUES (?, ?, ?)")
                .params(entityType, oldSlug, entityId).update();
    }

    @Transactional(propagation = Propagation.SUPPORTS)
    public Optional<UUID> resolve(String entityType, String oldSlug) {
        return jdbc.sql("SELECT entity_id FROM slug_redirects WHERE entity_type = ? AND old_slug = ?")
                .params(entityType, oldSlug).query(UUID.class).optional();
    }
}
