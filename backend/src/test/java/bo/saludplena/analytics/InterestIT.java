package bo.saludplena.analytics;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.catalog.ProductApiTest;
import bo.saludplena.support.ApiClient;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** F8.03: totales por día, sin datos de quien visita. */
class InterestIT extends ProductApiTest {

    private static final String CLICK = "/api/v1/public/events/whatsapp";
    private static final String INTEREST = "/api/v1/admin/analytics/interest";

    @Autowired
    InterestService service;

    private int hits(String term) {
        return jdbc.sql("SELECT coalesce(sum(hits), 0) FROM search_misses WHERE term = ?").param(term)
                .query(Integer.class).single();
    }

    private int clicks() {
        return jdbc.sql("SELECT coalesce(sum(hits), 0) FROM whatsapp_clicks WHERE place = 'CONTACT'")
                .query(Integer.class).single();
    }

    @Test
    void onlyPlainSearchesWithoutResultsAreCounted() {
        String term = "zzq" + unique().replaceAll("[^a-z]", "x");
        ApiClient visitor = browser();
        visitor.get(PUBLIC + "?q= " + term.toUpperCase() + " ").expect(200);
        visitor.get(PUBLIC + "?q=" + term).expect(200);
        visitor.get(PUBLIC + "?page=1&q=" + term).expect(200);
        visitor.get(PUBLIC + "?brand=ninguna&q=" + term).expect(200);
        assertThat(hits(term)).isEqualTo(2);

        for (String personal : List.of("ana@correo.test", "70012345", "700 12 345", "SP-ABC23")) {
            visitor.get(PUBLIC + "?q=" + personal).expect(200);
            assertThat(hits(personal.toLowerCase())).isZero();
        }
        assertThat(panel.get(INTEREST).expect(200).<List<String>>json("$.searches[*].term")).contains(term);
    }

    @Test
    void clicksAreCountedByPlaceAndLimited() {
        int before = clicks();
        ApiClient visitor = browser().withoutCsrf();
        visitor.post(CLICK, Map.of("place", "CONTACT")).expect(204);
        visitor.post(CLICK, Map.of("place", "CONTACT")).expect(204);
        visitor.post(CLICK, Map.of("place", "INVENTADO")).expect(400);
        visitor.post(CLICK, Map.of()).expect(400);
        assertThat(clicks()).isEqualTo(before + 2);
        for (int i = 0; i < 58; i++) {
            visitor.post(CLICK, Map.of("place", "CONTACT")).expect(204);
        }
        visitor.post(CLICK, Map.of("place", "CONTACT")).expect(429);
        assertThat(clicks()).isEqualTo(before + 60);
        assertThat(panel.get(INTEREST + "?days=7").expect(200).<List<String>>json("$.whatsapp[*].place"))
                .contains("CONTACT");
        panel.get(INTEREST + "?days=0").expect(400);
        loggedInAdmin(createUserWith("orders.read")).get(INTEREST).expect(403, "FORBIDDEN");
    }

    @Test
    void oldTotalsAreDeleted() {
        jdbc.sql("INSERT INTO search_misses (day, term) VALUES (?, 'muy viejo'), (?, 'reciente')")
                .params(LocalDate.now().minusMonths(14), LocalDate.now().minusMonths(11)).update();
        service.purge();
        assertThat(hits("muy viejo")).isZero();
        assertThat(hits("reciente")).isOne();
    }
}
