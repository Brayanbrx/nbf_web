package bo.saludplena.orders;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** F6: cotización, registro sin duplicados, enlace privado, historial propio y vencimientos. */
class OrderIT extends OrderApiTest {

    @Autowired
    OrderService service;

    private long countOrders(Item item) {
        return jdbc.sql("SELECT count(*) FROM order_items WHERE product_id = ?").param(UUID.fromString(item.id()))
                .query(Long.class).single();
    }

    private static String message(Result result) {
        return String.join(" ", result.<List<String>>json("$.fieldErrors[*].message"));
    }

    @Test
    void staffCanOnlySeeTheOrdersOfTheSelectedAccountWithBothPermissions() {
        ApiClient customer = loggedInCustomer();
        Item item = product("Prueba", "12.50");
        var entry = line(item.slug(), 1, "12.50");
        Result placed = send(customer, order("ACCOUNT", entry)).expect(201);
        send(customer, order("GUEST", entry)).expect(201);
        send(loggedInCustomer(), order("ACCOUNT", entry)).expect(201);
        String email = customer.get("/api/v1/customer/me").expect(200).json("$.email");
        Result search = panel.post("/api/v1/admin/customers/search", Map.of("query", email)).expect(200);
        String id = search.json("$.items[0].id");
        String path = PANEL + "/by-customer/" + id;
        loggedInAdmin(createUserWith("customers.read")).get(path).expect(403);
        loggedInAdmin(createUserWith("orders.read")).get(path).expect(403);
        panel.get(PANEL + "/by-customer/" + UUID.randomUUID()).expect(404);
        String account = "/api/v1/admin/customers/" + id;
        int version = panel.get(account).expect(200).json("$.version");
        panel.patch(account + "/status", Map.of("enabled", false, "version", version)).expect(200);
        Result history = panel.get(path + "?size=1").expect(200);
        assertThat(history.<Integer>json("$.total")).isEqualTo(1);
        assertThat(history.<String>json("$.items[0].reference")).isEqualTo(placed.<String>json("$.reference"));
        assertThat(history.<String>json("$.items[0].subtotal")).isEqualTo("12.50");
        assertThat(history.body()).doesNotContain("token", "contactPhone", "address");
        customer.get(OWN).expect(401);
    }

    @Test
    void aGuestRegistersAnOrderAndItKeepsWhatWasOrdered() {
        Item a = product("Magnesio", "150.50");
        Item b = published(brand, "Omega", "90", category, Map.of("availability", "ON_REQUEST"));
        Map<String, Object> body = order("GUEST", line(a.slug(), 2, "150.50"), line(b.slug(), 1, "90.00"));
        body.putAll(Map.of("contactName", " Ana ", "contactPhone", "70000000", "note", ""));
        Result registered = send(browser(), body).expect(201);
        assertThat(registered.<String>json("$.reference")).matches("SP-[2-9A-Z]{5}");
        String token = registered.json("$.token");
        assertThat(token).hasSizeGreaterThanOrEqualTo(43);

        // Cambiar el catálogo después no toca el pedido.
        edit(a, Map.of("name", "Otro nombre", "categoryId", category, "images", List.of(Map.of("imageId", photo()))))
                .expect(200);
        panel.patch(a.path("/price"), Map.of("basePrice", "999", "version", version(a))).expect(200);
        act(b, "archive").expect(200);

        Result detail = open(browser(), token).expect(200);
        assertThat(detail.response().getHeader("Cache-Control")).contains("no-store");
        assertThat(detail.<String>json("$.order.status")).isEqualTo("PENDING_CONFIRMATION");
        assertThat(detail.<List<String>>json("$.order.items[*].name")).containsExactly("Magnesio", "Omega");
        assertThat(detail.<List<String>>json("$.order.items[*].lineTotal")).containsExactly("301.00", "90.00");
        assertThat(detail.<String>json("$.order.items[1].availability")).isEqualTo("ON_REQUEST");
        assertThat(detail.<String>json("$.order.items[0].netContent")).isEqualTo("60 cápsulas");
        assertThat(detail.<String>json("$.order.subtotal")).isEqualTo("391.00");
        assertThat(detail.<String>json("$.order.currency")).isEqualTo("BOB");
        assertThat(detail.<Object>json("$.order.total")).isNull();
        assertThat(detail.<String>json("$.order.contactName")).isEqualTo("Ana");
        assertThat(detail.<Object>json("$.order.note")).isNull();
        assertThat(detail.<Object>json("$.order.delivery")).isNull();
        assertThat(detail.body()).doesNotContain(token, a.id(), orderId(registered).toString());

        // En la base solo está el hash, y el historial dice que fue un invitado.
        Map<String, Object> row = jdbc.sql("SELECT * FROM orders WHERE id = ?").param(orderId(registered))
                .query().singleRow();
        assertThat(row.get("customer_id")).isNull();
        assertThat(row.values().toString()).doesNotContain(token);
        assertThat(jdbc.sql("SELECT actor_type || ' ' || to_status FROM order_status_history WHERE order_id = ?")
                .param(orderId(registered)).query(String.class).list()).containsExactly("GUEST PENDING_CONFIRMATION");
    }

    @Test
    void theQuoteUsesCurrentDataAndExplainsWhatCannotBeOrdered() {
        Item a = product("A", "10.10");
        Item soldOut = published(brand, "B", "20", category, Map.of("availability", "OUT_OF_STOCK"));
        Item renamed = product("C", "5");
        String newSlug = "p-" + unique();
        edit(renamed, Map.of("slug", newSlug, "categoryId", category,
                "images", List.of(Map.of("imageId", photo())))).expect(200);

        List<Map<String, Object>> items = List.of(Map.of("product", a.slug(), "quantity", 3),
                Map.of("product", soldOut.slug(), "quantity", 1), Map.of("product", renamed.slug(), "quantity", 2),
                Map.of("product", "no-existe", "quantity", 1));
        Result quote = browser().post(ORDERS + "/quote", Map.of("items", items)).expect(200);
        assertThat(quote.<List<String>>json("$.lines[*].lineTotal")).containsExactly("30.30", "20.00", "10.00");
        assertThat(quote.<String>json("$.lines[1].availability")).isEqualTo("OUT_OF_STOCK");
        assertThat(quote.<String>json("$.lines[2].requested")).isEqualTo(renamed.slug());
        assertThat(quote.<String>json("$.lines[2].product")).isEqualTo(newSlug);
        assertThat(quote.<List<String>>json("$.missing")).containsExactly("no-existe");
        assertThat(quote.<String>json("$.subtotal")).isEqualTo("40.30");
        assertThat(quote.<Object>json("$.lines[0].image")).isNotNull();
        assertThat(quote.body()).doesNotContain(a.id());
    }

    @Test
    void differencesWithWhatThePersonSawAreExplainedBeforeRegistering() {
        Item changed = product("Cambia", "1234.50");
        Item soldOut = product("Se agota", "20");
        Item removed = product("Se retira", "30");
        Map<String, Object> body = order("GUEST", line(changed.slug(), 1, "1000.00"),
                line(soldOut.slug(), 1, "20.00"), line(removed.slug(), 1, "30.00"));
        edit(soldOut, Map.of("availability", "OUT_OF_STOCK", "categoryId", category,
                "images", List.of(Map.of("imageId", photo())))).expect(200);
        act(removed, "archive").expect(200);

        ApiClient client = browser();
        String key = UUID.randomUUID().toString();
        Result rejected = send(client, key, body).expect(409, "ORDER_CHANGED");
        assertThat(message(rejected)).contains("«Cambia» ahora cuesta Bs 1.234,50 (antes, Bs 1.000,00)",
                "«Se agota» se agotó", "ya no está en la tienda");
        assertThat(rejected.<List<String>>json("$.fieldErrors[*].field"))
                .containsExactly("items[0]", "items[1]", "items[2]");
        assertThat(countOrders(changed)).isZero();

        // Un precio más bajo que el real tampoco sirve, y el rechazo no gasta la clave.
        send(client, key, order("GUEST", line(changed.slug(), 1, "0.01"))).expect(409, "ORDER_CHANGED");
        send(client, key, order("GUEST", line(changed.slug(), 1, "1234.50"))).expect(201);
        assertThat(countOrders(changed)).isEqualTo(1);
    }

    @Test
    void repeatingTheSameAttemptReturnsTheSameOrder() {
        Item item = product("A", "10");
        Map<String, Object> body = order("GUEST", line(item.slug(), 1, "10.00"));
        String key = UUID.randomUUID().toString();
        ApiClient client = browser();
        Result first = send(client, key, body).expect(201);
        assertThat(send(client, key, body).expect(201).body()).isEqualTo(first.body());
        // Aunque el precio cambie entre medio: el pedido ya existe.
        panel.patch(item.path("/price"), Map.of("basePrice", "12", "version", version(item))).expect(200);
        assertThat(send(browser(), key, body).expect(201).body()).isEqualTo(first.body());
        send(client, key, with(body, "city", "Oruro")).expect(409, "IDEMPOTENCY_CONFLICT");
        // Otra identidad no recupera la respuesta de un invitado.
        Result other = send(loggedInCustomer(), key, with(body, "mode", "ACCOUNT"));
        other.expect(409, "IDEMPOTENCY_CONFLICT");
        assertThat(other.body()).doesNotContain(first.<String>json("$.reference"));
        assertThat(countOrders(item)).isEqualTo(1);

        // Pasado el plazo ya no se guarda la respuesta, pero la clave tampoco crea otro pedido.
        jdbc.sql("UPDATE order_idempotency SET expires_at = now() WHERE order_id = ?").param(orderId(first)).update();
        service.expireOverdue();
        assertThat(jdbc.sql("SELECT count(response_ciphertext) FROM order_idempotency WHERE order_id = ?")
                .param(orderId(first)).query(Long.class).single()).isZero();
        send(client, key, body).expect(409, "ALREADY_REGISTERED");
        assertThat(countOrders(item)).isEqualTo(1);
    }

    @Test
    void simultaneousSendsCreateOneOrder() throws Exception {
        Item item = product("A", "10");
        Map<String, Object> body = order("GUEST", line(item.slug(), 1, "10.00"));
        String key = UUID.randomUUID().toString();
        List<ApiClient> clients = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            clients.add(browser());
        }
        try (var pool = Executors.newFixedThreadPool(8)) {
            List<Callable<String>> sends = clients.stream()
                    .<Callable<String>>map(client -> () -> send(client, key, body).expect(201).body()).toList();
            List<String> bodies = new ArrayList<>();
            for (var future : pool.invokeAll(sends)) {
                bodies.add(future.get());
            }
            assertThat(bodies).hasSize(8).containsOnly(bodies.getFirst());
        }
        assertThat(countOrders(item)).isEqualTo(1);
    }

    @Test
    void invalidRequestsAreRejected() {
        Item item = product("A", "10");
        Map<String, Object> ok = line(item.slug(), 1, "10.00");
        Map<String, Object> body = order("GUEST", ok);
        ApiClient client = browser();
        List<Object> tooMany = new ArrayList<>();
        for (int i = 0; i < 31; i++) {
            tooMany.add(line("p-" + i, 1, "10.00"));
        }
        for (Map<String, Object> invalid : List.of(
                with(body, "customerId", UUID.randomUUID().toString()), with(body, "city", "  "),
                with(body, "contactPhone", "llámame"), with(body, "items", List.of()), with(body, "items", tooMany),
                with(body, "items", List.of(ok, ok)), with(body, "items", List.of(line(item.slug(), 0, "10.00"))),
                with(body, "items", List.of(line(item.slug(), 100, "10.00"))),
                with(body, "items", List.of(line(item.slug(), 1, "1e99"))), with(body, "mode", "OTRO"),
                with(body, "addressId", UUID.randomUUID().toString()), with(body, "note", "x".repeat(501)))) {
            send(client, invalid).expect(400);
        }
        client.post(ORDERS, body).expect(400);
        send(client, "no-es-uuid", body).expect(400);
        send(browser().withoutCsrf(), body).expect(403, "CSRF_INVALID");
        assertThat(countOrders(item)).isZero();
        // Un importe que envíe el navegador se ignora: no existe ese campo.
        Result sent = send(client, with(with(body, "subtotal", "1.00"), "total", "1.00")).expect(201);
        assertThat(open(client, sent.json("$.token")).expect(200).<String>json("$.order.subtotal")).isEqualTo("10.00");
    }

    @Test
    void theAccountComesOnlyFromTheSession() {
        Item item = product("A", "10");
        Map<String, Object> body = order("ACCOUNT", line(item.slug(), 1, "10.00"));
        send(browser(), body).expect(401, "UNAUTHENTICATED");
        send(panel, body).expect(403, "FORBIDDEN");

        ApiClient ana = loggedInCustomer();
        Map<String, Object> home = Map.of("label", "Casa", "recipient", "Ana", "city", "Cochabamba", "addressLine",
                "Av. Ejemplo 123", "reference", "Portón azul", "phone", "70000000", "isDefault", true);
        String addressId = ana.post("/api/v1/customer/addresses", home).expect(201).json("$.id");
        Result own = send(ana, with(body, "addressId", addressId)).expect(201);
        Result asGuest = send(ana, with(body, "mode", "GUEST")).expect(201);

        // Mismo tipo de pedido; con la sesión abierta, «invitado» sigue siendo invitado.
        Result list = ana.get(OWN).expect(200);
        assertThat(list.<List<String>>json("$.items[*].reference")).containsExactly(own.<String>json("$.reference"));
        assertThat(list.<Integer>json("$.items[0].products")).isEqualTo(1);
        assertThat(list.<String>json("$.items[0].subtotal")).isEqualTo("10.00");
        assertThat(jdbc.sql("SELECT customer_id IS NULL FROM orders WHERE id = ?").param(orderId(asGuest))
                .query(Boolean.class).single()).isTrue();

        // La dirección es una copia.
        ana.delete("/api/v1/customer/addresses/" + addressId).expect(204);
        String path = OWN + "/" + list.<String>json("$.items[0].id");
        Result detail = ana.get(path).expect(200);
        assertThat(detail.<String>json("$.city")).isEqualTo("Cochabamba");
        assertThat(detail.<String>json("$.delivery.reference")).isEqualTo("Portón azul");
        for (Result result : List.of(list, detail)) {
            assertThat(result.body()).doesNotContain("token", own.<String>json("$.token"));
        }

        // Nada de otra persona: ni su pedido ni su dirección.
        ApiClient other = loggedInCustomer();
        String otherAddress = other.post("/api/v1/customer/addresses", home).expect(201).json("$.id");
        assertField(send(ana, with(body, "addressId", otherAddress)), "addressId");
        other.get(path).expect(404, "NOT_FOUND");
        other.post(path + "/reorder-preview", null).expect(404, "NOT_FOUND");
        assertThat(other.get(OWN).expect(200).<Integer>json("$.total")).isZero();
        ana.get(OWN + "/" + orderId(asGuest)).expect(404, "NOT_FOUND");
    }

    @Test
    void onlyTheCurrentPrivateLinkOpensTheOrder() {
        Item item = product("A", "10");
        ApiClient ana = loggedInCustomer();
        Result registered = send(ana, order("ACCOUNT", line(item.slug(), 1, "10.00"))).expect(201);
        String token = registered.json("$.token");
        UUID id = orderId(registered);
        ApiClient stranger = browser();
        open(stranger, token).expect(200);
        for (String wrong : List.of(registered.<String>json("$.reference"), id.toString(), token + "x", "")) {
            open(stranger, wrong).expect(404, "NOT_FOUND");
        }
        stranger.get(ORDERS + "/private").expect(404, "NOT_FOUND");
        stranger.get(ORDERS + "/" + token).expect(404);

        // Vencido o revocado, el enlace deja de abrir; la cuenta sigue viendo su pedido.
        jdbc.sql("UPDATE orders SET access_expires_at = now() WHERE id = ?").param(id).update();
        open(stranger, token).expect(404, "NOT_FOUND");
        jdbc.sql("UPDATE orders SET access_expires_at = now() + interval '1 day', access_token_hash = NULL WHERE id = ?")
                .param(id).update();
        open(stranger, token).expect(404, "NOT_FOUND");
        ana.get(OWN + "/" + id).expect(200);
    }

    @Test
    void guessingLinksIsLimitedButARealOneAlwaysOpens() {
        Item item = product("A", "10");
        ApiClient client = browser();
        String token = send(client, order("GUEST", line(item.slug(), 1, "10.00"))).expect(201).json("$.token");
        for (int i = 0; i < 50; i++) {
            open(client, "inventado-" + i).expect(404);
        }
        open(client, "inventado").expect(429, "TOO_MANY_REQUESTS");
        open(client, token).expect(200);
    }

    @Test
    void unconfirmedRequestsExpireOnceAndPaidOrdersNever() {
        Item item = product("A", "10");
        ApiClient client = browser();
        Map<String, Object> body = order("GUEST", line(item.slug(), 1, "10.00"));
        Result late = send(client, body).expect(201);
        Result recent = send(client, body).expect(201);
        Result paid = send(client, body).expect(201);
        jdbc.sql("UPDATE orders SET status = 'PAID' WHERE id = ?").param(orderId(paid)).update();
        for (Result order : List.of(late, paid)) {
            jdbc.sql("UPDATE orders SET expires_at = now() WHERE id = ?").param(orderId(order)).update();
        }
        service.expireOverdue();
        service.expireOverdue();
        assertThat(open(client, late.json("$.token")).<String>json("$.order.status")).isEqualTo("EXPIRED");
        assertThat(open(client, recent.json("$.token")).<String>json("$.order.status"))
                .isEqualTo("PENDING_CONFIRMATION");
        assertThat(open(client, paid.json("$.token")).<String>json("$.order.status")).isEqualTo("PAID");
        assertThat(jdbc.sql("""
                SELECT actor_type || ' ' || coalesce(from_status, '-') || ' ' || to_status
                FROM order_status_history WHERE order_id = ? ORDER BY id
                """).param(orderId(late)).query(String.class).list())
                .containsExactly("GUEST - PENDING_CONFIRMATION", "SYSTEM PENDING_CONFIRMATION EXPIRED");
        // Los plazos iniciales de los ajustes: 72 horas y 7 días.
        assertThat(jdbc.sql("""
                SELECT expires_at - created_at BETWEEN interval '71 hours 59 minutes' AND interval '72 hours 1 minute'
                   AND access_expires_at - created_at BETWEEN interval '167 hours 59 minutes' AND interval '168 hours 1 minute'
                FROM orders WHERE id = ?
                """).param(orderId(recent)).query(Boolean.class).single()).isTrue();
    }

    @Test
    void buyingAgainProposesTodaysPricesAndCreatesNothing() {
        Item a = product("A", "10");
        Item b = product("B", "20");
        ApiClient ana = loggedInCustomer();
        send(ana, order("ACCOUNT", line(a.slug(), 2, "10.00"), line(b.slug(), 1, "20.00"))).expect(201);
        panel.patch(a.path("/price"), Map.of("basePrice", "12", "version", version(a))).expect(200);
        act(b, "archive").expect(200);
        String id = ana.get(OWN).expect(200).json("$.items[0].id");
        Result preview = ana.post(OWN + "/" + id + "/reorder-preview", null).expect(200);
        assertThat(preview.<List<String>>json("$[*].product")).containsExactly(a.slug(), null);
        assertThat(preview.<List<String>>json("$[*].previousPrice")).containsExactly("10.00", "20.00");
        assertThat(preview.<List<String>>json("$[*].unitPrice")).containsExactly("12.00", null);
        assertThat(preview.<Integer>json("$[0].quantity")).isEqualTo(2);
        assertThat(ana.get(OWN).<Integer>json("$.total")).isEqualTo(1);
    }

    @Test
    void theHistoryIsPagedFromNewestToOldest() {
        Item item = product("A", "10");
        ApiClient ana = loggedInCustomer();
        List<String> references = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            references.addFirst(send(ana, order("ACCOUNT", line(item.slug(), 1, "10.00"))).expect(201)
                    .json("$.reference"));
        }
        Result first = ana.get(OWN + "?size=2").expect(200);
        assertThat(first.<Integer>json("$.total")).isEqualTo(3);
        assertThat(first.<List<String>>json("$.items[*].reference")).isEqualTo(references.subList(0, 2));
        assertThat(ana.get(OWN + "?size=2&page=1").expect(200).<List<String>>json("$.items[*].reference"))
                .isEqualTo(references.subList(2, 3));
    }

    @Test
    void theExchangeRatePreviewListsPendingOrdersOfTheBrand() {
        Brand imported = brand("USD", "9.80");
        publish(imported);
        Item item = published(imported, "Importado", "10", category, Map.of());
        Result pending = send(browser(), order("GUEST", line(item.slug(), 1, "98.00"))).expect(201);
        Result paid = send(browser(), order("GUEST", line(item.slug(), 1, "98.00"))).expect(201);
        jdbc.sql("UPDATE orders SET status = 'PAID' WHERE id = ?").param(orderId(paid)).update();
        String rate = "/api/v1/admin/brands/" + imported.id() + "/exchange-rate";
        Result preview = panel.post(rate + "/preview", Map.of("exchangeRate", "10.00")).expect(200);
        assertThat(preview.<List<String>>json("$.pendingOrders[*].reference"))
                .containsExactly(pending.<String>json("$.reference"));
    }
}
