package bo.saludplena.analytics;

import bo.saludplena.security.RateLimiter;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Cuenta sin identificar a nadie: no guarda personas, direcciones IP, horas ni dispositivos. */
@Service
public class InterestService {

    /** Desde qué parte de la tienda se abrió WhatsApp. */
    enum Place {
        ORDER, CART, CONTACT, HELP, OTHER
    }

    record PlaceCount(Place place, long hits) {
    }

    record TermCount(String term, long hits, LocalDate lastDay) {
    }

    record Interest(LocalDate since, List<PlaceCount> whatsapp, List<TermCount> searches) {
    }

    private static final Logger log = LoggerFactory.getLogger(InterestService.class);
    private static final ZoneId BOLIVIA = ZoneId.of("America/La_Paz");
    private static final int MAX_TERM = 60;
    /** Un robot no puede llenar la tabla: a partir de aquí, ese día solo suman las palabras ya vistas. */
    private static final int MAX_TERMS_PER_DAY = 500;
    private static final int TOP = 15;
    private static final int MONTHS_KEPT = 13;
    /** Correos, teléfonos, documentos y referencias de pedido que alguien pegue en el buscador. */
    private static final Pattern PERSONAL = Pattern.compile(".*(@|[0-9][0-9 .-]{4,}[0-9]|sp-[2-9a-z]{5}).*");

    private final JdbcClient jdbc;
    private final RateLimiter limiter;

    InterestService(JdbcClient jdbc, RateLimiter limiter) {
        this.jdbc = jdbc;
        this.limiter = limiter;
    }

    /** Una búsqueda que no encontró nada. Si no se puede contar, la búsqueda responde igual. */
    public void searchMissed(String query) {
        String term = query.strip().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
        if (term.length() < 2 || term.length() > MAX_TERM || PERSONAL.matcher(term).matches()) {
            return;
        }
        try {
            jdbc.sql("""
                    INSERT INTO search_misses AS m (day, term)
                    SELECT CAST(:day AS date), :term
                     WHERE (SELECT count(*) FROM search_misses WHERE day = :day) < :max
                        OR EXISTS (SELECT 1 FROM search_misses WHERE day = :day AND term = :term)
                    ON CONFLICT (day, term) DO UPDATE SET hits = m.hits + 1
                    """).param("day", today()).param("term", term).param("max", MAX_TERMS_PER_DAY).update();
        } catch (DataAccessException ex) {
            log.warn("No se pudo contar una búsqueda sin resultados: {}", ex.getClass().getSimpleName());
        }
    }

    void whatsappOpened(Place place, String ip) {
        limiter.hit("event-ip", ip);
        jdbc.sql("""
                INSERT INTO whatsapp_clicks AS w (day, place) VALUES (?, ?)
                ON CONFLICT (day, place) DO UPDATE SET hits = w.hits + 1
                """).params(today(), place.name()).update();
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Interest last(int days) {
        LocalDate since = today().minusDays(days - 1L);
        return new Interest(since,
                jdbc.sql("""
                        SELECT place, sum(hits) AS hits FROM whatsapp_clicks WHERE day >= ?
                        GROUP BY place ORDER BY hits DESC, place
                        """).param(since)
                        .query((rs, n) -> new PlaceCount(Place.valueOf(rs.getString(1)), rs.getLong(2))).list(),
                jdbc.sql("""
                        SELECT term, sum(hits) AS hits, max(day) AS last_day FROM search_misses WHERE day >= ?
                        GROUP BY term ORDER BY hits DESC, last_day DESC, term LIMIT ?
                        """).params(since, TOP)
                        .query((rs, n) -> new TermCount(rs.getString(1), rs.getLong(2),
                                rs.getObject(3, LocalDate.class))).list());
    }

    @Scheduled(fixedDelay = 24 * 60 * 60 * 1000L, initialDelay = 20 * 60 * 1000L)
    void purge() {
        LocalDate limit = today().minusMonths(MONTHS_KEPT);
        jdbc.sql("DELETE FROM search_misses WHERE day < ?").param(limit).update();
        jdbc.sql("DELETE FROM whatsapp_clicks WHERE day < ?").param(limit).update();
    }

    private static LocalDate today() {
        return LocalDate.ofInstant(Instant.now(), BOLIVIA);
    }
}
