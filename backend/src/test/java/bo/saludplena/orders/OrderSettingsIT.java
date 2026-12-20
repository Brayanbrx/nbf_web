package bo.saludplena.orders;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import bo.saludplena.support.TestImages;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

/** F7: las reglas de los pedidos y el QR de cobro se cambian desde el panel. */
class OrderSettingsIT extends OrderApiTest {

    private static final Map<String, Object> DEFAULTS = Map.of("requestHours", 72, "quoteHours", 24,
            "paymentHours", 48, "accessDays", 7, "maxQuantity", 99, "maxProducts", 30, "nameRequired", false,
            "phoneRequired", false, "cashEnabled", true);

    private Result update(Map<String, Object> changes) {
        Map<String, Object> body = new HashMap<>(DEFAULTS);
        body.putAll(changes);
        body.put("version", panel.get(SETTINGS).<Integer>json("$.version"));
        return panel.put(SETTINGS, body);
    }

    @AfterEach
    void restore() {
        update(Map.of()).expect(200);
    }

    private String daysAndHours(String column, UUID order) {
        return jdbc.sql("SELECT round(extract(epoch FROM " + column + " - now()) / 3600) FROM orders WHERE id = ?")
                .param(order).query(String.class).single();
    }

    @Test
    void newOrdersFollowTheRulesOfThePanel() {
        Item a = product("A", "10");
        Item b = product("B", "10");
        ApiClient client = browser();
        Map<String, Object> body = order("GUEST", line(a.slug(), 3, "10.00"), line(b.slug(), 1, "10.00"));
        UUID before = orderId(send(client, body).expect(201));

        update(Map.of("requestHours", 5, "accessDays", 2, "maxQuantity", 2, "maxProducts", 1, "nameRequired", true,
                "phoneRequired", true, "cashEnabled", false, "cashNote", " Solo en La Paz. ")).expect(200);
        Result site = client.get("/api/v1/public/settings").expect(200);
        assertThat(site.<Map<String, Object>>json("$.orders")).containsExactlyInAnyOrderEntriesOf(
                Map.of("maxQuantity", 2, "maxProducts", 1, "nameRequired", true, "phoneRequired", true,
                        "cashEnabled", false, "cashNote", "Solo en La Paz."));

        assertField(send(client, body), "items");
        body = order("GUEST", line(a.slug(), 3, "10.00"));
        assertField(send(client, body), "items");
        body = order("GUEST", line(a.slug(), 2, "10.00"));
        assertField(send(client, body), "contactName");
        body.put("contactName", "Ana");
        assertField(send(client, body), "contactPhone");
        body.put("contactPhone", "70000000");
        UUID after = orderId(send(client, body).expect(201));
        assertThat(daysAndHours("expires_at", after)).isEqualTo("5");
        assertThat(daysAndHours("access_expires_at", after)).isEqualTo("48");
        // Lo ya registrado conserva su plazo.
        assertThat(daysAndHours("expires_at", before)).isEqualTo("72");

        // También se puede permitir más de lo que había.
        update(Map.of("maxQuantity", 500)).expect(200);
        send(client, order("GUEST", line(a.slug(), 400, "10.00"))).expect(201);
    }

    @Test
    void valuesOutOfRangeAndOldVersionsAreRejected() {
        assertField(update(Map.of("requestHours", 0)), "requestHours");
        assertField(update(Map.of("paymentHours", 721)), "paymentHours");
        assertField(update(Map.of("accessDays", 91)), "accessDays");
        assertField(update(Map.of("maxQuantity", 1000)), "maxQuantity");
        assertField(update(Map.of("maxProducts", 101)), "maxProducts");
        assertField(update(Map.of("cashNote", "x".repeat(301))), "cashNote");
        Map<String, Object> old = new HashMap<>(DEFAULTS);
        old.put("version", -1);
        panel.put(SETTINGS, old).expect(409, "STALE_VERSION");
        loggedInAdmin(createUserWith("settings.read")).put(SETTINGS, old).expect(403, "FORBIDDEN");
    }

    @Test
    void changingTheQrNeedsItsPermissionAndThePassword() {
        useNewQr();
        String image = panel.upload("QR", "qr.png", TestImages.png(400, 400)).expect(201).json("$.id");
        int version = panel.get(SETTINGS).json("$.version");
        Map<String, Object> body = Map.of("imageId", image, "version", version);
        panel.put(QR, body).expect(403, "REAUTHENTICATION_REQUIRED");
        assertField(panel.put(QR, with(body, "currentPassword", "otra")), "currentPassword");
        loggedInAdmin(createUserWith("settings.read", "settings.update"))
                .put(QR, with(body, "currentPassword", PASSWORD)).expect(403, "FORBIDDEN");
        // Un logo no sirve como QR.
        String logo = panel.upload("LOGO", "logo.png", TestImages.png(400, 400)).expect(201).json("$.id");
        assertField(changeQr(logo), "imageId");
        assertThat(panel.get(SETTINGS).<Integer>json("$.version")).isEqualTo(version);

        changeQr(image).expect(200);
        assertThat(jdbc.sql("SELECT count(*) FROM audit_logs WHERE action = 'settings.qr_updated'")
                .query(Long.class).single()).isPositive();
        // En uso, no se puede borrar; y nunca está en la carpeta pública.
        panel.delete("/api/v1/admin/media/" + image).expect(409, "MEDIA_IN_USE");
        browser().get(QR).expect(401, "UNAUTHENTICATED");
    }

    @Test
    void ordersAlreadyQuotedKeepTheirQr() {
        byte[] first = useNewQr();
        Item item = product("A", "10");
        Result sent = send(browser(), order("GUEST", line(item.slug(), 1, "10.00"))).expect(201);
        UUID id = orderId(sent);
        Map<String, Object> offer = Map.of("lines", List.of(Map.of("productId", item.id(), "quantity", 1)),
                "currentPrices", false, "shippingAmount", "0", "version", version("orders", id));
        panel.post(PANEL + "/" + id + "/confirm", offer).expect(200);

        byte[] second = useNewQr();
        assertThat(second).isNotEqualTo(first);
        assertThat(panel.get(SETTINGS).<List<String>>json("$.ordersWithOldQr"))
                .contains(sent.<String>json("$.reference"));
        String token = sent.json("$.token");
        bearer(browser(), token).post(ORDERS + "/private/accept-quote", Map.of("revision", 1)).expect(200);
        assertThat(bearer(browser(), token).get(ORDERS + "/private/qr").expect(200).response()
                .getContentAsByteArray()).isEqualTo(first);
    }

    @Test
    void nothingIsQuotedWithoutAQr() {
        jdbc.sql("UPDATE order_settings SET qr_asset_id = NULL").update();
        panel.get(QR).expect(404, "NOT_FOUND");
        Item item = product("A", "10");
        UUID id = orderId(send(browser(), order("GUEST", line(item.slug(), 1, "10.00"))).expect(201));
        assertThat(panel.get(PANEL + "/" + id).expect(200).<Boolean>json("$.qrReady")).isFalse();
        panel.post(PANEL + "/" + id + "/confirm", Map.of("lines",
                List.of(Map.of("productId", item.id(), "quantity", 1)), "currentPrices", false,
                "shippingAmount", "0", "version", 0)).expect(409, "QR_REQUIRED");
        assertThat(jdbc.sql("SELECT status FROM orders WHERE id = ?").param(id).query(String.class).single())
                .isEqualTo("PENDING_CONFIRMATION");
    }
}
