package bo.saludplena.orders;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** F7: cotización del vendedor, aceptación, QR, pago y entrega, con todos los pasos que no se permiten. */
class OrderFlowIT extends OrderApiTest {

    /** Pedido registrado: el enlace del cliente y la ruta del panel. */
    private record Placed(UUID id, String reference, String token) {

        String panelPath(String suffix) {
            return PANEL + "/" + id + suffix;
        }

        String ownPath(String suffix) {
            return OWN + "/" + id + suffix;
        }
    }

    @Autowired
    OrderService service;

    private byte[] qr;

    @BeforeEach
    void loadQr() {
        qr = useNewQr();
    }

    private Placed place(ApiClient client, String mode, Object... lines) {
        Result sent = send(client, order(mode, lines)).expect(201);
        return new Placed(orderId(sent), sent.json("$.reference"), sent.json("$.token"));
    }

    private Placed place(Item item) {
        return place(browser(), "GUEST", line(item.slug(), 1, "10.00"));
    }

    private int version(Placed order) {
        return version("orders", order.id());
    }

    private static Map<String, Object> quoted(Item item, int quantity) {
        return Map.of("productId", item.id(), "quantity", quantity);
    }

    private Map<String, Object> proposal(Placed order, String shipping, Object... lines) {
        return new HashMap<>(Map.of("lines", List.of(lines), "currentPrices", false, "shippingAmount", shipping,
                "version", version(order)));
    }

    private Result propose(Placed order, String shipping, Object... lines) {
        return panel.post(order.panelPath("/confirm"), proposal(order, shipping, lines));
    }

    private Result accept(Placed order, int revision) {
        return bearer(browser(), order.token()).post(ORDERS + "/private/accept-quote", Map.of("revision", revision));
    }

    private Result qr(Placed order) {
        return bearer(browser(), order.token()).get(ORDERS + "/private/qr");
    }

    private Result act(Placed order, String action, Map<String, Object> data) {
        return panel.post(order.panelPath("/" + action), with(data, "version", version(order)));
    }

    private Placed accepted(Item item) {
        Placed order = place(item);
        propose(order, "5", quoted(item, 1)).expect(200);
        accept(order, 1).expect(200);
        return order;
    }

    private String status(Placed order) {
        return jdbc.sql("SELECT status FROM orders WHERE id = ?").param(order.id()).query(String.class).single();
    }

    private void overdue(Placed order) {
        jdbc.sql("UPDATE orders SET expires_at = now() WHERE id = ?").param(order.id()).update();
        jdbc.sql("UPDATE order_quotes SET expires_at = now() WHERE order_id = ?").param(order.id()).update();
    }

    private List<String> audited(Placed order) {
        return jdbc.sql("SELECT action FROM audit_logs WHERE resource_id = ? ORDER BY id")
                .param(order.id().toString()).query(String.class).list();
    }

    @Test
    void anOrderGoesFromTheShopToDelivered() {
        Item a = product("Magnesio", "0.10");
        Item b = product("Omega", "1234.55");
        Placed order = place(browser(), "GUEST", line(a.slug(), 3, "0.10"), line(b.slug(), 2, "1234.55"));
        qr(order).expect(409, "QR_NOT_AVAILABLE");

        Map<String, Object> offer = proposal(order, "20.3", quoted(a, 3), quoted(b, 2));
        offer.put("message", " Sale mañana ");
        Result quote = panel.post(order.panelPath("/confirm"), offer).expect(200);
        assertThat(quote.<String>json("$.order.status")).isEqualTo("PENDING_ACCEPTANCE");
        Result seen = open(browser(), order.token()).expect(200);
        // 0,30 + 2.469,10 + 20,30, al centavo.
        assertThat(seen.<String>json("$.order.total")).isEqualTo("2489.70");
        assertThat(seen.<String>json("$.order.shippingAmount")).isEqualTo("20.30");
        assertThat(seen.<String>json("$.order.quote.message")).isEqualTo("Sale mañana");
        assertThat(seen.<List<String>>json("$.order.quote.changes")).isEmpty();
        assertThat(seen.<Object>json("$.order.expiresAt")).isNotNull();
        qr(order).expect(409, "QR_NOT_AVAILABLE");

        assertThat(accept(order, 1).expect(200).<String>json("$.order.status")).isEqualTo("CONFIRMED");
        Result image = qr(order).expect(200);
        assertThat(image.response().getContentAsByteArray()).isEqualTo(qr);
        assertThat(image.response().getContentType()).isEqualTo("image/png");
        assertThat(image.response().getHeader("Cache-Control")).contains("no-store");

        assertField(act(order, "payments/verify", Map.of("method", "BANK", "amount", "2489.69")), "amount");
        Result paid = act(order, "payments/verify", Map.of("method", "BANK", "amount", "2489.70", "bankReference", "OP-1")).expect(200);
        assertThat(paid.<String>json("$.payments[0].amount")).isEqualTo("2489.70");
        assertThat(paid.<Object>json("$.order.expiresAt")).isNull();
        qr(order).expect(409, "QR_NOT_AVAILABLE");

        // Cambiar el catálogo después no toca lo que se pagó.
        panel.patch(a.path("/price"), Map.of("basePrice", "99", "version", version(a))).expect(200);
        act(order, "ship", Map.of("note", "Flota Ejemplo, guía 123")).expect(200);
        act(order, "deliver", Map.of()).expect(200);
        Result end = open(browser(), order.token()).expect(200);
        assertThat(end.<String>json("$.order.total")).isEqualTo("2489.70");
        assertThat(end.<List<String>>json("$.order.items[*].unitPrice")).containsExactly("0.10", "1234.55");
        assertThat(end.<List<String>>json("$.order.history[*].status")).containsExactly("PENDING_CONFIRMATION",
                "PENDING_ACCEPTANCE", "CONFIRMED", "PAID", "SHIPPED", "DELIVERED");
        assertThat(end.<String>json("$.order.history[4].note")).isEqualTo("Flota Ejemplo, guía 123");
        // El cliente no ve quién lo atendió ni los datos internos del pago.
        assertThat(end.body()).doesNotContain("OP-1", order.id().toString(),
                paid.<String>json("$.payments[0].recordedBy"));
        assertThat(audited(order)).containsExactly("order.quoted", "order.accepted", "payment.verified",
                "order.shipped", "order.delivered");
    }

    @Test
    void theSellerQuotesOnlyWhatCanBeDelivered() {
        Item a = product("A", "10");
        Item b = product("B", "20");
        Item c = product("C", "1000");
        Item other = product("Ajeno", "5");
        Placed order = place(browser(), "GUEST", line(a.slug(), 2, "10.00"), line(b.slug(), 1, "20.00"),
                line(c.slug(), 1, "1000.00"));
        panel.patch(c.path("/price"), Map.of("basePrice", "1100", "version", version(c))).expect(200);
        Result detail = panel.get(order.panelPath("")).expect(200);
        assertThat(detail.<List<String>>json("$.requested[*].currentPrice")).containsExactly("10.00", "20.00", "1100.00");

        for (List<Map<String, Object>> lines : List.of(List.of(quoted(other, 1)), List.of(quoted(a, 1), quoted(a, 1)),
                List.of(quoted(a, 0)))) {
            assertField(propose(order, "0", lines.toArray()), "lines");
        }
        assertField(propose(order, "-1", quoted(a, 1)), "shippingAmount");
        assertField(propose(order, "1.005", quoted(a, 1)), "shippingAmount");
        propose(order, "0", quoted(a, 1000)).expect(400);
        assertThat(status(order)).isEqualTo("PENDING_CONFIRMATION");

        propose(order, "0", quoted(a, 1), quoted(b, 0), quoted(c, 1)).expect(200);
        Result seen = open(browser(), order.token()).expect(200);
        assertThat(seen.<List<String>>json("$.order.quote.changes"))
                .containsExactly("«A»: 1 en lugar de 2.", "«B» no está disponible.");
        assertThat(seen.<String>json("$.order.total")).isEqualTo("1010.00");

        Map<String, Object> today = with(proposal(order, "0", quoted(c, 1)), "currentPrices", true);
        Result second = panel.post(order.panelPath("/confirm"), today).expect(200);
        assertThat(second.<List<String>>json("$.order.quote.changes"))
                .contains("«C» cuesta Bs 1.100,00 (antes, Bs 1.000,00).");
        // Lo que pidió el cliente y la primera cotización siguen ahí.
        assertThat(second.<List<Integer>>json("$.requested[*].quantity")).containsExactly(2, 1, 1);
        assertThat(second.<List<String>>json("$.quotes[*].total")).containsExactly("1100.00", "1010.00");
        assertThat(second.<Object>json("$.quotes[1].replacedAt")).isNotNull();
    }

    @Test
    void onlyTheCurrentQuoteCanBeAccepted() {
        Item item = product("A", "10");
        Placed order = place(item);
        accept(order, 1).expect(409, "INVALID_TRANSITION");
        propose(order, "5", quoted(item, 1)).expect(200);
        propose(order, "8", quoted(item, 1)).expect(200);
        accept(order, 1).expect(409, "QUOTE_CHANGED");
        accept(order, 2).expect(200);
        // Doble clic o reintento: mismo resultado y un solo registro.
        accept(order, 2).expect(200);
        assertThat(audited(order)).containsExactly("order.quoted", "order.quoted", "order.accepted");

        // Cambiar un total aceptado exige un motivo y retira el QR hasta que vuelva a aceptar.
        assertField(propose(order, "9", quoted(item, 1)), "reason");
        panel.post(order.panelPath("/confirm"), with(proposal(order, "9", quoted(item, 1)), "reason", "Subió el envío"))
                .expect(200);
        qr(order).expect(409, "QR_NOT_AVAILABLE");
        accept(order, 2).expect(409, "QUOTE_CHANGED");
        assertThat(accept(order, 3).expect(200).<String>json("$.order.total")).isEqualTo("19.00");
        // El motivo es para el vendedor.
        assertThat(open(browser(), order.token()).body()).doesNotContain("Subió el envío");
    }

    @Test
    void theAccountAndTheLinkUseTheSameRules() {
        Item item = product("A", "10");
        ApiClient ana = loggedInCustomer();
        Placed own = place(ana, "ACCOUNT", line(item.slug(), 1, "10.00"));
        Placed guest = place(ana, "GUEST", line(item.slug(), 1, "10.00"));
        for (Placed order : List.of(own, guest)) {
            propose(order, "5", quoted(item, 1)).expect(200);
        }
        ana.get(own.ownPath("/qr")).expect(409, "QR_NOT_AVAILABLE");

        // Ni otra cuenta, ni un pedido de invitado, ni un enlace ajeno.
        ApiClient other = loggedInCustomer();
        Map<String, Object> first = Map.of("revision", 1);
        other.post(own.ownPath("/accept-quote"), first).expect(404, "NOT_FOUND");
        ana.post(guest.ownPath("/accept-quote"), first).expect(404, "NOT_FOUND");
        bearer(browser(), own.reference()).post(ORDERS + "/private/accept-quote", first).expect(404, "NOT_FOUND");
        browser().post(ORDERS + "/private/accept-quote", first).expect(404, "NOT_FOUND");
        assertThat(status(own)).isEqualTo("PENDING_ACCEPTANCE");

        assertThat(ana.post(own.ownPath("/accept-quote"), first).expect(200).<String>json("$.status"))
                .isEqualTo("CONFIRMED");
        accept(guest, 1).expect(200);
        assertThat(ana.get(own.ownPath("/qr")).expect(200).response().getContentAsByteArray()).isEqualTo(qr);
        other.get(own.ownPath("/qr")).expect(404, "NOT_FOUND");
        ana.get(guest.ownPath("/qr")).expect(404, "NOT_FOUND");
        assertThat(jdbc.sql("""
                SELECT actor_type FROM order_status_history WHERE to_status = 'CONFIRMED' AND order_id IN (?, ?)
                ORDER BY id
                """).params(own.id(), guest.id()).query(String.class).list()).containsExactly("CUSTOMER", "GUEST");

        // El enlace vence; el historial de la cuenta y su QR, no.
        jdbc.sql("UPDATE orders SET access_expires_at = now() WHERE id = ?").param(own.id()).update();
        qr(own).expect(404, "NOT_FOUND");
        accept(own, 1).expect(404, "NOT_FOUND");
        ana.get(own.ownPath("")).expect(200);
        ana.get(own.ownPath("/qr")).expect(200);
    }

    @Test
    void theOwnerCanAcceptAfterThePrivateLinkHasExpired() {
        Item item = product("A", "10");
        ApiClient customer = loggedInCustomer();
        Placed order = place(customer, "ACCOUNT", line(item.slug(), 1, "10.00"));
        propose(order, "5", quoted(item, 1)).expect(200);
        jdbc.sql("UPDATE orders SET access_expires_at = now() WHERE id = ?").param(order.id()).update();
        accept(order, 1).expect(404, "NOT_FOUND");
        customer.get(order.ownPath("/qr")).expect(409, "QR_NOT_AVAILABLE");
        customer.post(order.ownPath("/accept-quote"), Map.of("revision", 1)).expect(200);
        customer.get(order.ownPath("/qr")).expect(200);
        qr(order).expect(404, "NOT_FOUND");
    }

    @Test
    void stepsOutOfOrderAreRejected() {
        Item item = product("A", "10");
        Placed order = accepted(item);
        Map<String, Object> amount = Map.of("method", "BANK", "amount", "15.00");
        Map<String, Map<String, Object>> actions = Map.of(
                "confirm", with(proposal(order, "5", quoted(item, 1)), "reason", "Cambio"),
                "cancel", Map.of("reason", "Cliente"), "expire", Map.of(), "ship", Map.of(), "deliver", Map.of(),
                "payments/verify", amount, "payments/refund", with(amount, "reason", "Falla"));
        Map<String, Set<String>> allowed = Map.of(
                "PENDING_CONFIRMATION", Set.of("confirm", "cancel", "expire"),
                "PENDING_ACCEPTANCE", Set.of("confirm", "cancel", "expire"),
                "CONFIRMED", Set.of("confirm", "cancel", "expire", "payments/verify"),
                "PAID", Set.of("ship", "deliver", "payments/refund"),
                "SHIPPED", Set.of("deliver", "payments/refund"),
                "DELIVERED", Set.of("payments/refund"),
                "CANCELLED", Set.of(), "EXPIRED", Set.of(), "REFUNDED", Set.of());
        assertThat(allowed).hasSameSizeAs(OrderStatus.values());
        allowed.forEach((status, valid) -> actions.forEach((action, data) -> {
            jdbc.sql("UPDATE orders SET status = ?, expires_at = now(), total = 15, subtotal = 10 WHERE id = ?")
                    .params(status, order.id()).update();
            jdbc.sql("DELETE FROM payments WHERE order_id = ?").param(order.id()).update();
            Result result = act(order, action, data);
            if (valid.contains(action)) {
                result.expect(200);
            } else {
                result.expect(409, "INVALID_TRANSITION");
                assertThat(status(order)).as("%s desde %s", action, status).isEqualTo(status);
            }
        }));
    }

    @Test
    void twoPeopleCannotRegisterTheSamePayment() throws Exception {
        Item item = product("A", "10");
        Placed order = accepted(item);
        Map<String, Object> payment = Map.of("method", "BANK", "amount", "15.00", "version", version(order));
        List<ApiClient> sellers = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            sellers.add(loggedInAdmin(createAdmin()));
        }
        try (var pool = Executors.newFixedThreadPool(4)) {
            List<Callable<Integer>> clicks = sellers.stream().<Callable<Integer>>map(seller -> () -> seller
                    .post(order.panelPath("/payments/verify"), payment).response().getStatus()).toList();
            List<Integer> statuses = new ArrayList<>();
            for (var future : pool.invokeAll(clicks)) {
                statuses.add(future.get());
            }
            assertThat(statuses).containsExactlyInAnyOrder(200, 409, 409, 409);
        }
        panel.post(order.panelPath("/payments/verify"), payment).expect(409, "STALE_VERSION");
        act(order, "payments/verify", Map.of("method", "BANK", "amount", "15.00")).expect(409, "INVALID_TRANSITION");
        assertThat(jdbc.sql("SELECT count(*) FROM payments WHERE order_id = ?").param(order.id()).query(Long.class)
                .single()).isEqualTo(1);

        // La devolución es completa, con motivo y una sola vez.
        assertField(act(order, "payments/refund", Map.of("method", "BANK", "amount", "15.00", "reason", " ")), "reason");
        assertField(act(order, "payments/refund", Map.of("method", "BANK", "amount", "14.00", "reason", "Falla")), "amount");
        act(order, "payments/refund", Map.of("method", "BANK", "amount", "15.00", "reason", "Falla")).expect(200);
        act(order, "payments/refund", Map.of("method", "BANK", "amount", "15.00", "reason", "Falla")).expect(409, "INVALID_TRANSITION");
    }

    @Test
    void cashIsRegisteredWithoutABankReference() {
        Placed order = accepted(product("A", "10"));
        assertField(act(order, "payments/verify", Map.of("amount", "15.00")), "method");
        assertField(act(order, "payments/verify", Map.of("method", "CASH", "amount", "15.00", "bankReference", "OP-1")),
                "bankReference");
        Result paid = act(order, "payments/verify", Map.of("method", "CASH", "amount", "15.00")).expect(200);
        assertThat(paid.<String>json("$.order.status")).isEqualTo("PAID");
        assertThat(paid.<String>json("$.payments[0].method")).isEqualTo("CASH");
        // Se puede devolver por otro medio.
        Result refunded = act(order, "payments/refund",
                Map.of("method", "BANK", "amount", "15.00", "bankReference", "OP-2", "reason", "Falla")).expect(200);
        assertThat(refunded.<List<String>>json("$.payments[*].method")).containsExactly("CASH", "BANK");
        assertThat(open(browser(), order.token()).expect(200).body()).doesNotContain("CASH", "OP-2");
    }

    @Test
    void quotesExpireButAnAcceptedOrderWaitsForTheSeller() {
        Item item = product("A", "10");
        Placed quoted = place(item);
        propose(quoted, "5", quoted(item, 1)).expect(200);
        Placed accepted = accepted(item);
        act(accepted, "expire", Map.of()).expect(409, "NOT_OVERDUE");
        overdue(quoted);
        overdue(accepted);

        // El plazo vale aunque la tarea que vence pedidos todavía no haya pasado.
        accept(quoted, 1).expect(409, "QUOTE_EXPIRED");
        qr(accepted).expect(409, "QR_NOT_AVAILABLE");
        service.expireOverdue();
        assertThat(status(quoted)).isEqualTo("EXPIRED");
        assertThat(status(accepted)).isEqualTo("CONFIRMED");
        accept(quoted, 1).expect(409, "INVALID_TRANSITION");

        // Un pago que llegó tarde se puede verificar; si no llegó, se marca como vencido.
        Placed unpaid = accepted(item);
        overdue(unpaid);
        act(unpaid, "expire", Map.of()).expect(200);
        act(accepted, "payments/verify", Map.of("method", "BANK", "amount", "15.00")).expect(200);
    }

    @Test
    void theSellerCanReplaceALostLink() {
        Item item = product("A", "10");
        Placed order = place(item);
        jdbc.sql("UPDATE orders SET access_expires_at = now() WHERE id = ?").param(order.id()).update();
        open(browser(), order.token()).expect(404);
        propose(order, "5", quoted(item, 1)).expect(200);
        open(browser(), order.token()).expect(404, "NOT_FOUND");
        Result renewed = act(order, "access-link", Map.of()).expect(200);
        String token = renewed.json("$.token");
        open(browser(), token).expect(200);
        act(order, "access-link", Map.of()).expect(200);
        open(browser(), token).expect(404, "NOT_FOUND");
        assertThat(panel.get(order.panelPath("")).body()).doesNotContain("token");
        assertThat(jdbc.sql("SELECT count(*) FROM audit_logs WHERE changes::text LIKE ?").param("%" + token + "%")
                .query(Long.class).single()).isZero();
    }

    @Test
    void ordersAreFoundByWhatTheCustomerSays() {
        Item item = product("A", "10");
        String name = "Íñigo " + unique();
        Map<String, Object> body = order("GUEST", line(item.slug(), 1, "10.00"));
        body.putAll(Map.of("contactName", name, "contactPhone", "71234567"));
        Result sent = send(browser(), body).expect(201);
        String reference = sent.json("$.reference");
        for (String query : List.of(reference.toLowerCase(), "inigo " + name.substring(6))) {
            assertThat(panel.get(PANEL + "?q=" + query).expect(200).<List<String>>json("$.items[*].reference"))
                    .containsExactly(reference);
        }
        assertThat(panel.get(PANEL + "?q=" + reference + "&status=PAID,SHIPPED").expect(200).<Integer>json("$.total"))
                .isZero();
        assertThat(panel.get(PANEL + "?q=" + reference + "&status=PAID,PENDING_CONFIRMATION").expect(200)
                .<Integer>json("$.total")).isEqualTo(1);
        panel.get(PANEL + "?status=OTRO").expect(400);
        // Los comodines de SQL son texto.
        assertThat(panel.get(PANEL + "?q=%25").expect(200).<Integer>json("$.total")).isZero();
    }

    @Test
    void dashboardSeparatesCurrentWorkFromVerifiedPayments() {
        String path = PANEL + "/summary";
        ApiClient analyst = loggedInAdmin(createUserWith("analytics.read"));
        analyst.get(PANEL).expect(403, "FORBIDDEN");
        loggedInAdmin(createUserWith("orders.read")).get(path).expect(403, "FORBIDDEN");
        Result before = analyst.get(path).expect(200);
        Item item = product("A", "10");
        Placed order = place(item);
        Result pending = analyst.get(path).expect(200);
        assertThat(pending.<Integer>json("$.publishedProducts")).isEqualTo(before.<Integer>json("$.publishedProducts") + 1);
        assertThat(pending.<Integer>json("$.pending")).isEqualTo(before.<Integer>json("$.pending") + 1);
        propose(order, "5", quoted(item, 1)).expect(200);
        Result quoted = analyst.get(path).expect(200);
        assertThat(quoted.<Integer>json("$.pending")).isEqualTo(before.<Integer>json("$.pending"));
        assertThat(quoted.<Integer>json("$.awaitingAcceptance")).isEqualTo(before.<Integer>json("$.awaitingAcceptance") + 1);
        accept(order, 1).expect(200);
        Result accepted = analyst.get(path).expect(200);
        assertThat(accepted.<Integer>json("$.confirmed")).isEqualTo(before.<Integer>json("$.confirmed") + 1);
        assertThat(accepted.<Integer>json("$.verifiedPayments")).isEqualTo(before.<Integer>json("$.verifiedPayments"));
        act(order, "payments/verify", Map.of("method", "BANK", "amount", "15.00")).expect(200);
        act(order, "deliver", Map.of()).expect(200);
        act(order, "payments/refund", Map.of("method", "BANK", "amount", "15.00", "reason", "Prueba")).expect(200);
        Result after = analyst.get(path).expect(200);
        assertThat(after.<Integer>json("$.confirmed")).isEqualTo(before.<Integer>json("$.confirmed"));
        assertThat(after.<Integer>json("$.verifiedPayments")).isEqualTo(before.<Integer>json("$.verifiedPayments") + 1);
        assertThat(after.<Map<String, Object>>json("$")).containsOnlyKeys("pending", "awaitingAcceptance",
                "confirmed", "verifiedPayments", "publishedProducts");
    }

    @Test
    void everyStepNeedsItsOwnPermission() {
        Item item = product("A", "10");
        Placed order = accepted(item);
        act(order, "payments/verify", Map.of("method", "BANK", "amount", "15.00")).expect(200);
        ApiClient dispatcher = loggedInAdmin(createUserWith("orders.read", "orders.ship"));
        assertThat(dispatcher.get(order.panelPath("")).expect(200).<Object>json("$.payments")).isNull();
        Map<String, Object> body = Map.of("method", "BANK", "amount", "15.00", "reason", "x", "version", version(order));
        dispatcher.post(order.panelPath("/payments/refund"), body).expect(403, "FORBIDDEN");
        dispatcher.post(order.panelPath("/deliver"), body).expect(403, "FORBIDDEN");
        dispatcher.post(order.panelPath("/ship"), body).expect(200);
    }
}
