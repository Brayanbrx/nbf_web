package bo.saludplena.content;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiIntegrationTest;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** F5: ajustes del sitio y páginas legales. */
class ContentIT extends ApiIntegrationTest {

    private static final String SETTINGS = "/api/v1/admin/settings";
    private static final String PUBLIC_SETTINGS = "/api/v1/public/settings";
    private static final String NOTICE = "/api/v1/admin/pages/aviso-suplementos";

    private ApiClient panel;

    @BeforeEach
    void logIn() {
        panel = loggedInAdmin(createAdmin());
    }

    /** La fila de ajustes es única y la comparten todas las pruebas. */
    @AfterEach
    void restore() {
        jdbc.sql("UPDATE site_settings SET site_name = 'Salud Plena Bolivia', whatsapp = NULL, city = NULL").update();
        jdbc.sql("UPDATE content_pages SET published = FALSE").update();
    }

    private Map<String, Object> settings(Map<String, Object> changes) {
        Map<String, Object> body = new HashMap<>(Map.of("siteName", "Salud Plena Bolivia",
                "version", panel.get(SETTINGS).expect(200).<Integer>json("$.version")));
        body.putAll(changes);
        return body;
    }

    @Test
    void theNameAndContactChangeInTheStoreWithoutDeploying() {
        assertThat(browser().get(PUBLIC_SETTINGS).expect(200).<String>json("$.siteName"))
                .isEqualTo("Salud Plena Bolivia");
        panel.put(SETTINGS, settings(Map.of("siteName", " Salud Plena ", "whatsapp", "59170000000",
                "city", "La Paz", "address", "  "))).expect(200);
        ApiClient.Result result = browser().get(PUBLIC_SETTINGS).expect(200);
        assertThat(result.<String>json("$.siteName")).isEqualTo("Salud Plena");
        assertThat(result.<String>json("$.whatsapp")).isEqualTo("59170000000");
        assertThat(result.<String>json("$.address")).isNull();
        assertThat(jdbc.sql("SELECT count(*) FROM audit_logs WHERE action = 'settings.updated'")
                .query(Integer.class).single()).isPositive();
    }

    @Test
    void configuredNameReachesAccountMailAndTheWorkbook() throws IOException {
        String name = "Tienda 100% Andina";
        panel.put(SETTINGS, settings(Map.of("siteName", name))).expect(200);
        String email = UUID.randomUUID() + "@saludplena.test";
        browser().post("/api/v1/customer/auth/register", Map.of(
                "name", "Prueba", "email", email, "password", PASSWORD)).expect(202);
        outbox.run();
        var message = mail.to(email).getLast();
        assertThat(message.subject()).isEqualTo("Confirma tu correo en " + name);
        assertThat(message.textBody().strip()).contains("cuenta de " + name).endsWith(name);
        var response = panel.get("/api/v1/admin/imports/template").response();
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(response.getContentAsByteArray()))) {
            assertThat(book.getSheet("Instrucciones").getRow(0).getCell(0).getStringCellValue()).isEqualTo(name);
        }
    }

    @Test
    void invalidContactDataIsRejected() {
        for (Map<String, Object> wrong : List.<Map<String, Object>>of(Map.of("siteName", " "),
                Map.of("siteName", "Tienda\r\nOtro encabezado"),
                Map.of("whatsapp", "+591 700 00000"), Map.of("email", "sin-arroba"),
                Map.of("facebookUrl", "https://otro-sitio.test/pagina"), Map.of("instagramUrl", "javascript:alert(1)"),
                Map.of("tiktokUrl", "http://www.tiktok.com/@x"))) {
            panel.put(SETTINGS, settings(wrong)).expect(400);
        }
        Map<String, Object> stale = settings(Map.of("version", 999));
        panel.put(SETTINGS, stale).expect(409);
    }

    @Test
    void theHomeAndHowToBuyTextsAreEditedInThePanel() {
        String path = SETTINGS + "/texts";
        Map<String, Object> original = panel.get(path).expect(200).json("$");
        assertThat(browser().get(PUBLIC_SETTINGS).expect(200).<String>json("$.texts.steps[0].title"))
                .isEqualTo("Elige tus productos");

        Map<String, Object> changed = new HashMap<>(original);
        changed.put("heroTitle", " Otro título ");
        changed.put("steps", List.of(Map.of("title", "Único paso", "text", "Así.")));
        changed.put("questions", List.of());
        panel.put(path, changed).expect(200);
        ApiClient.Result result = browser().get(PUBLIC_SETTINGS).expect(200);
        assertThat(result.<String>json("$.texts.heroTitle")).isEqualTo("Otro título");
        assertThat(result.<List<String>>json("$.texts.steps[*].title")).containsExactly("Único paso");
        assertThat(result.<List<Object>>json("$.texts.questions")).isEmpty();
        panel.put(path, changed).expect(409);

        Map<String, Object> next = new HashMap<>(original);
        next.put("version", panel.get(path).expect(200).<Integer>json("$.version"));
        for (Map<String, Object> wrong : List.<Map<String, Object>>of(Map.of("heroTitle", " "),
                Map.of("steps", List.of()), Map.of("questions", List.of(Map.of("title", "¿Sin respuesta?", "text", " "))))) {
            Map<String, Object> body = new HashMap<>(next);
            body.putAll(wrong);
            panel.put(path, body).expect(400);
        }
        panel.put(path, next).expect(200);
        assertThat(jdbc.sql("SELECT count(*) FROM audit_logs WHERE action = 'texts.updated'")
                .query(Integer.class).single()).isPositive();
    }

    @Test
    void draftPagesAreNotPublicAndIncompleteOnesCannotBePublished() {
        browser().get("/api/v1/public/pages/aviso-suplementos").expect(404);
        assertThat(browser().get(PUBLIC_SETTINGS).expect(200).<List<String>>json("$.pages[*].slug")).isEmpty();

        List<Map<String, Object>> pages = panel.get("/api/v1/admin/pages").expect(200).json("$");
        assertThat(pages).extracting(p -> p.get("slug"))
                .containsExactly("terminos", "privacidad", "aviso-suplementos");
        Map<String, Object> terms = pages.getFirst();
        panel.put("/api/v1/admin/pages/terminos", Map.of("title", terms.get("title"), "body", terms.get("body"),
                "published", true, "version", terms.get("version"))).expect(400);

        Map<String, Object> notice = pages.getLast();
        panel.put(NOTICE, Map.of("title", notice.get("title"), "body", notice.get("body"), "published", true,
                "version", notice.get("version"))).expect(200);
        assertThat(browser().get("/api/v1/public/pages/aviso-suplementos").expect(200).<String>json("$.body"))
                .contains("No son medicamentos");
        assertThat(browser().get(PUBLIC_SETTINGS).expect(200).<List<String>>json("$.pages[*].slug"))
                .containsExactly("aviso-suplementos");
        panel.put("/api/v1/admin/pages/no-existe", Map.of("title", "x", "body", "x", "published", false,
                "version", 0)).expect(404);
    }
}
