package bo.saludplena.orders;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** Gate de F12: un combo de dos marcas se vende por el mismo circuito y su venta no cambia al editarlo. */
class BundleOrderIT extends OrderApiTest {

    @Autowired
    OrderService service;

    private Brand other;
    private Item a;
    private Item b;

    private Bundle mixed(String price) {
        other = publishedBrand();
        a = product("Magnesio", "100.00");
        b = published(other, "Creatina", "50.00", category, Map.of());
        return publishedBundle("Combo energía", price, part(a, 2), part(b, 1));
    }

    private static Map<String, Object> bundleLine(Bundle bundle, int quantity, String shownPrice) {
        return Map.of("bundle", bundle.slug(), "quantity", quantity, "shownPrice", shownPrice);
    }

    private Result confirm(UUID id, boolean currentPrices, Object... lines) {
        return panel.post(PANEL + "/" + id + "/confirm", Map.of("lines", List.of(lines), "currentPrices",
                currentPrices, "shippingAmount", "10", "version", version("orders", id)));
    }

    @Test
    void aBundleOfTwoBrandsIsSoldAndKeepsWhatItCarried() {
        useNewQr();
        Bundle combo = mixed("220.00");
        Result quote = browser().post(ORDERS + "/quote", Map.of("items", List.of(
                Map.of("bundle", combo.slug(), "quantity", 2), Map.of("product", a.slug(), "quantity", 1))));
        assertThat(quote.expect(200).<String>json("$.subtotal")).isEqualTo("540.00");
        assertThat(quote.<List<String>>json("$.lines[*].type")).containsExactly("BUNDLE", "PRODUCT");
        assertThat(quote.<List<String>>json("$.lines[0].components[*].name")).containsExactly("Magnesio", "Creatina");

        Result sent = send(browser(), order("GUEST", bundleLine(combo, 2, "220.00"), line(a.slug(), 1, "100.00")))
                .expect(201);
        UUID id = orderId(sent);
        String token = sent.json("$.token");

        // Cambia todo: el precio, los productos, el nombre y hasta su estado.
        panel.patch(a.path("/price"), Map.of("basePrice", "999.00", "version", version(a))).expect(200);
        editBundle(combo, Map.of("name", "Otro nombre", "items", List.of(part(b, 3)))).expect(200);
        fixPrice(combo, "1.00").expect(200);

        Result inPanel = panel.get(PANEL + "/" + id).expect(200);
        assertThat(inPanel.<String>json("$.requested[0].name")).isEqualTo("Combo energía");
        assertThat(inPanel.<Boolean>json("$.requested[0].contentChanged")).isTrue();
        assertThat(inPanel.<String>json("$.requested[0].currentPrice")).isNull();
        assertThat(inPanel.<String>json("$.requested[1].currentPrice")).isEqualTo("999.00");

        // Con los precios de hoy solo cambia el producto: el combo de hoy ya es otro.
        Result quoted = confirm(id, true, Map.of("bundleId", combo.id(), "quantity", 1),
                Map.of("productId", a.id(), "quantity", 1)).expect(200);
        assertThat(quoted.<String>json("$.order.total")).isEqualTo("1229.00");
        confirm(id, false, Map.of("bundleId", combo.id(), "quantity", 1),
                Map.of("productId", a.id(), "quantity", 0)).expect(200);
        act(combo, "archive").expect(200);

        ApiClient customer = browser();
        bearer(customer, token).post(ORDERS + "/private/accept-quote", Map.of("revision", 2)).expect(200);
        bearer(customer, token).get(ORDERS + "/private/qr").expect(200);
        Result seen = open(customer, token).expect(200);
        assertThat(seen.<String>json("$.order.total")).isEqualTo("230.00");
        assertThat(seen.<String>json("$.order.items[0].unitPrice")).isEqualTo("220.00");
        assertThat(seen.<String>json("$.order.items[0].brandName")).isNull();
        assertThat(seen.<List<Integer>>json("$.order.items[0].components[*].quantity")).containsExactly(2, 1);
        assertThat(seen.<List<String>>json("$.order.items[0].components[*].brandName"))
                .containsExactly(brand.name(), other.name());
        assertThat(seen.<List<String>>json("$.order.quote.changes"))
                .containsExactly("«Combo energía»: 1 en lugar de 2.", "«Magnesio» no está disponible.");
        panel.post(PANEL + "/" + id + "/payments/verify",
                Map.of("method", "BANK", "amount", "230.00", "version", version("orders", id))).expect(200);
    }

    @Test
    void changesAreExplainedInsteadOfRegistered() {
        Bundle combo = mixed(null);
        Result changed = send(browser(), order("GUEST", bundleLine(combo, 1, "200.00")))
                .expect(409, "ORDER_CHANGED");
        assertThat(changed.<String>json("$.fieldErrors[0].message"))
                .isEqualTo("«Combo energía» ahora cuesta Bs 250,00 (antes, Bs 200,00).");
        edit(b, Map.of("availability", "OUT_OF_STOCK", "categoryId", category,
                "images", List.of(Map.of("imageId", photo())))).expect(200);
        assertThat(send(browser(), order("GUEST", bundleLine(combo, 1, "250.00"))).expect(409, "ORDER_CHANGED")
                .<String>json("$.fieldErrors[0].message")).isEqualTo("«Combo energía» se agotó.");
        act(b, "unpublish").expect(200);
        Result gone = browser().post(ORDERS + "/quote",
                Map.of("items", List.of(Map.of("bundle", combo.slug(), "quantity", 1)))).expect(200);
        assertThat(gone.<List<String>>json("$.missingBundles")).containsExactly(combo.slug());
        assertThat(gone.<List<String>>json("$.missing")).isEmpty();
        send(browser(), order("GUEST", bundleLine(combo, 1, "250.00"))).expect(409, "ORDER_CHANGED");
    }

    @Test
    void aLineIsOfAProductOrOfABundle() {
        Bundle combo = mixed(null);
        Map<String, Object> both = new HashMap<>(bundleLine(combo, 1, "250.00"));
        both.put("product", a.slug());
        send(browser(), order("GUEST", both)).expect(400, "VALIDATION_ERROR");
        send(browser(), order("GUEST", Map.of("quantity", 1, "shownPrice", "1.00"))).expect(400, "VALIDATION_ERROR");
        send(browser(), order("GUEST", bundleLine(combo, 1, "250.00"), bundleLine(combo, 2, "250.00")))
                .expect(400, "VALIDATION_ERROR");
        assertThat(jdbc.sql("SELECT count(*) FROM order_items WHERE num_nonnulls(product_id, bundle_id) <> 1")
                .query(Integer.class).single()).isZero();
    }

    @Test
    void aProductAndABundleMayShareTheirAddress() {
        Bundle combo = mixed(null);
        editBundle(combo, Map.of("slug", a.slug(), "items", List.of(part(a, 1)))).expect(200);
        Result quote = browser().post(ORDERS + "/quote", Map.of("items", List.of(
                Map.of("bundle", a.slug(), "quantity", 1), Map.of("product", a.slug(), "quantity", 1))));
        assertThat(quote.expect(200).<List<String>>json("$.lines[*].type")).containsExactly("BUNDLE", "PRODUCT");
    }

    @Test
    void reorderingExplainsThatTheBundleIsDifferent() {
        Bundle combo = mixed(null);
        ApiClient customer = loggedInCustomer();
        UUID id = orderId(send(customer, order("ACCOUNT", bundleLine(combo, 1, "250.00"))).expect(201));
        Result same = customer.post(OWN + "/" + id + "/reorder-preview", null).expect(200);
        assertThat(same.<String>json("$[0].type")).isEqualTo("BUNDLE");
        assertThat(same.<Boolean>json("$[0].contentChanged")).isFalse();
        editBundle(combo, Map.of("items", List.of(part(a, 1)))).expect(200);
        Result changed = customer.post(OWN + "/" + id + "/reorder-preview", null).expect(200);
        assertThat(changed.<Boolean>json("$[0].contentChanged")).isTrue();
        assertThat(changed.<String>json("$[0].unitPrice")).isEqualTo("100.00");
    }

    @Test
    void hidingABrandWarnsAboutPendingBundles() {
        Bundle combo = mixed(null);
        Result sent = send(browser(), order("GUEST", bundleLine(combo, 1, "250.00"))).expect(201);
        assertThat(jdbc.sql("""
                SELECT count(*) FROM order_items i JOIN orders o ON o.id = i.order_id
                WHERE o.reference = ? AND i.brand_id IS NULL""").param(sent.<String>json("$.reference"))
                .query(Integer.class).single()).isEqualTo(1);
        assertThat(service.pendingOrders(UUID.fromString(other.id()))).hasSize(1);
        assertThat(service.pendingOrders(UUID.fromString(brand.id()))).hasSize(1);
    }
}
