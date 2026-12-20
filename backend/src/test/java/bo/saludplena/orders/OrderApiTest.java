package bo.saludplena.orders;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.catalog.ProductApiTest;
import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import bo.saludplena.support.TestImages;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;

/** Pedidos de prueba, registrados por la API igual que desde la tienda. */
abstract class OrderApiTest extends ProductApiTest {

    static final String ORDERS = "/api/v1/public/orders";
    static final String OWN = "/api/v1/customer/orders";
    static final String PANEL = "/api/v1/admin/orders";
    static final String SETTINGS = "/api/v1/admin/settings/orders";
    static final String QR = "/api/v1/admin/settings/qr";

    Brand brand;
    String category;

    @BeforeEach
    void createBrand() {
        brand = publishedBrand();
        category = category("Cat " + unique(), null);
    }

    Item product(String name, String price) {
        return published(brand, name, price, category, Map.of("netContent", "60 cápsulas"));
    }

    static Map<String, Object> line(String slug, int quantity, String shownPrice) {
        return Map.of("product", slug, "quantity", quantity, "shownPrice", shownPrice);
    }

    static Map<String, Object> order(String mode, Object... lines) {
        return new HashMap<>(Map.of("mode", mode, "items", List.of(lines), "city", "La Paz"));
    }

    static Map<String, Object> with(Map<String, Object> body, String field, Object value) {
        Map<String, Object> copy = new HashMap<>(body);
        copy.put(field, value);
        return copy;
    }

    static Result send(ApiClient client, String key, Map<String, Object> body) {
        return client.header("Idempotency-Key", key).post(ORDERS, body);
    }

    static Result send(ApiClient client, Map<String, Object> body) {
        return send(client, UUID.randomUUID().toString(), body);
    }

    static ApiClient bearer(ApiClient client, String token) {
        return client.header("Authorization", "Bearer " + token);
    }

    static Result open(ApiClient client, String token) {
        return bearer(client, token).get(ORDERS + "/private");
    }

    UUID orderId(Result registered) {
        return jdbc.sql("SELECT id FROM orders WHERE reference = ?").param(registered.<String>json("$.reference"))
                .query(UUID.class).single();
    }

    static void assertField(Result result, String field) {
        assertThat(result.expect(400, "VALIDATION_ERROR").<String>json("$.fieldErrors[0].field")).isEqualTo(field);
    }

    /** Deja un QR de cobro nuevo y devuelve la imagen que debe recibir el cliente. */
    byte[] useNewQr() {
        String id = panel.upload("QR", "qr.png", TestImages.png(400, 400)).expect(201).json("$.id");
        changeQr(id).expect(200);
        return panel.get(QR).expect(200).response().getContentAsByteArray();
    }

    Result changeQr(String imageId) {
        return panel.put(QR, Map.of("imageId", imageId, "currentPassword", PASSWORD, "version",
                panel.get(SETTINGS).<Integer>json("$.version")));
    }
}
