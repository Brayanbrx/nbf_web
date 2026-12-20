package bo.saludplena.customers;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.notifications.EmailMessage;
import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiIntegrationTest;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

/** Registro voluntario, correo, recuperación, aislamiento y direcciones (REQ-CUS-01 a 04, 09; REQ-SEC-07). */
class CustomerAccountIT extends ApiIntegrationTest {

    private static final String AUTH = "/api/v1/customer/auth";
    private static final String ME = "/api/v1/customer/me";
    private static final String ADDRESSES = "/api/v1/customer/addresses";
    private static final String NEW_PASSWORD = "contraseña nueva y larga";

    @AfterEach
    void restoreMail() {
        mail.setDown(false);
    }

    private static String newEmail() {
        return "cliente-" + UUID.randomUUID() + "@saludplena.test";
    }

    private static Map<String, String> registration(String email) {
        return Map.of("name", "Ana Prueba", "email", email, "password", PASSWORD);
    }

    private ApiClient.Result login(ApiClient client, String email, String password) {
        return client.post(AUTH + "/login", Map.of("email", email, "password", password));
    }

    private ApiClient verifiedCustomer(String email) {
        ApiClient client = browser();
        client.post(AUTH + "/register", registration(email)).expect(202);
        outbox.run();
        client.post(AUTH + "/verify-email", Map.of("token", mail.lastToken(email))).expect(204);
        login(client, email, PASSWORD).expect(204);
        return client;
    }

    private static Map<String, Object> address(String label, boolean isDefault) {
        Map<String, Object> body = new HashMap<>();
        body.put("label", label);
        body.put("recipient", "Ana Prueba");
        body.put("city", "Cochabamba");
        body.put("addressLine", "Av. Ejemplo 123");
        body.put("reference", "");
        body.put("phone", "+591 70000000");
        body.put("isDefault", isDefault);
        return body;
    }

    @Test
    void staffCanRevokeSessionsWithoutGivingAccessBackToOldCookies() {
        String base = "/api/v1/admin/customers";
        String email = newEmail();
        ApiClient first = verifiedCustomer(email);
        ApiClient second = browser();
        login(second, email, PASSWORD).expect(204);
        ApiClient reader = loggedInAdmin(createUserWith("customers.read"));
        ApiClient operator = loggedInAdmin(createUserWith("customers.read", "customers.disable"));
        ApiClient.Result list = reader.post(base + "/search?status=ACTIVE&size=1",
                Map.of("query", email.toUpperCase())).expect(200);
        assertThat(list.<Integer>json("$.total")).isEqualTo(1);
        assertThat(list.<Map<String, Object>>json("$.items[0]")).containsOnlyKeys("id", "name", "email", "status");
        assertThat(reader.get(base + "?size=999").expect(200).<Integer>json("$.size")).isEqualTo(100);
        assertThat(reader.post(base + "/search?page=1&size=1", Map.of("query", email)).expect(200)
                .<List<Object>>json("$.items")).isEmpty();
        String id = list.json("$.items[0].id");
        String path = base + "/" + id;
        ApiClient.Result detail = reader.get(path).expect(200);
        assertThat(detail.<Map<String, Object>>json("$"))
                .containsOnlyKeys("id", "name", "email", "status", "createdAt", "version", "erased");
        int version = detail.json("$.version");
        Map<String, Object> disable = Map.of("enabled", false, "version", version);
        reader.patch(path + "/status", disable).expect(403);
        loggedInAdmin(createAdmin()).withoutCsrf().patch(path + "/status", disable).expect(403);
        ApiClient.Result disabled = operator.patch(path + "/status", disable).expect(200);
        assertThat(disabled.<String>json("$.status")).isEqualTo("DISABLED");
        operator.patch(path + "/status", disable).expect(409, "STALE_VERSION");
        first.get(ME).expect(401);
        login(browser(), email, PASSWORD).expect(403, "ACCOUNT_DISABLED");
        operator.patch(path + "/status", Map.of("enabled", true, "version", version + 1)).expect(200);
        second.get(ME).expect(401);
        login(browser(), email, PASSWORD).expect(204);
        assertThat(jdbc.sql("SELECT action FROM audit_logs WHERE resource_id = ? AND actor_type = 'ADMIN' ORDER BY id")
                .param(id).query(String.class).list()).containsExactly("customer.disabled", "customer.enabled");
    }

    @Test
    void erasingRemovesEveryPersonalDataAndKeepsTheSale() {
        String email = newEmail();
        ApiClient customer = verifiedCustomer(email);
        customer.post(ADDRESSES, address("Casa", true)).expect(201);
        String id = jdbc.sql("SELECT id::text FROM customers WHERE email = ?").param(email).query(String.class).single();
        UUID order = UUID.randomUUID();
        jdbc.sql("""
                INSERT INTO orders (id, reference, customer_id, access_token_hash, access_expires_at, status, city,
                    contact_name, contact_phone, note, delivery_recipient, delivery_address, subtotal)
                VALUES (?, 'SP-BAJA2', ?::uuid, repeat('b', 64), now() + interval '1 day', 'PAID', 'Cochabamba',
                    'Ana Prueba', '70000000', 'Portón verde', 'Ana Prueba', 'Av. Ejemplo 123', 10)
                """).params(order, id).update();
        ApiClient panel = loggedInAdmin(createAdmin());
        String path = "/api/v1/admin/customers/" + id;
        int version = panel.get(path).expect(200).json("$.version");
        panel.post(path + "/erase", Map.of("currentPassword", PASSWORD, "version", version))
                .expect(409, "CUSTOMER_NOT_DISABLED");
        panel.patch(path + "/status", Map.of("enabled", false, "version", version)).expect(200);
        Map<String, Object> erase = Map.of("currentPassword", PASSWORD, "version", version + 1);
        loggedInAdmin(createUserWith("customers.read", "customers.disable")).post(path + "/erase", erase)
                .expect(403, "PROTECTED_ROLE");
        panel.post(path + "/erase", Map.of("version", version + 1)).expect(403, "REAUTHENTICATION_REQUIRED");
        panel.post(path + "/erase", erase).expect(409, "CUSTOMER_HAS_OPEN_ORDERS");
        jdbc.sql("UPDATE orders SET status = 'DELIVERED' WHERE id = ?").param(order).update();
        ApiClient.Result erased = panel.post(path + "/erase", erase).expect(200);
        assertThat(erased.<Boolean>json("$.erased")).isTrue();
        assertThat(erased.<String>json("$.email")).doesNotContain(email);

        // Nada de la persona queda en ninguna tabla con sus datos; la venta sí.
        assertThat(jdbc.sql("""
                SELECT (SELECT count(*) FROM customer_addresses WHERE customer_id = ?::uuid)
                     + (SELECT count(*) FROM notification_outbox WHERE customer_id = ?::uuid)
                     + (SELECT count(*) FROM customers WHERE email = ? OR (id = ?::uuid AND phone IS NOT NULL))
                     + (SELECT count(*) FROM orders o WHERE id = ? AND to_jsonb(o)::text ~ 'Ana|70000000|Portón|Ejemplo')
                """).params(id, id, email, id, order).query(Long.class).single()).isZero();
        assertThat(jdbc.sql("SELECT city || ' ' || subtotal FROM orders WHERE id = ?").param(order)
                .query(String.class).single()).isEqualTo("Cochabamba 10.00");
        int last = erased.json("$.version");
        panel.patch(path + "/status", Map.of("enabled", true, "version", last)).expect(409, "CUSTOMER_ERASED");
        login(browser(), email, PASSWORD).expect(401);
        // El correo queda libre.
        browser().post(AUTH + "/register", registration(email)).expect(202);
        jdbc.sql("DELETE FROM orders WHERE id = ?").param(order).update();
    }

    @Test
    void reactivationNeverVerifiesAnEmail() {
        String email = newEmail();
        ApiClient customer = browser();
        customer.post(AUTH + "/register", registration(email)).expect(202);
        outbox.run();
        String token = mail.lastToken(email);
        ApiClient panel = loggedInAdmin(createAdmin());
        String id = panel.post("/api/v1/admin/customers/search", Map.of("query", email))
                .expect(200).json("$.items[0].id");
        String path = "/api/v1/admin/customers/" + id + "/status";
        panel.patch(path, Map.of("enabled", false, "version", 0)).expect(200);
        ApiClient.Result result = panel.patch(path, Map.of("enabled", true, "version", 1)).expect(200);
        assertThat(result.<String>json("$.status")).isEqualTo("PENDING_VERIFICATION");
        customer.post(AUTH + "/verify-email", Map.of("token", token)).expect(400, "TOKEN_INVALID");
        login(customer, email, PASSWORD).expect(403, "EMAIL_NOT_VERIFIED");
    }

    @Test
    void registerVerifyAndLogin() {
        String email = newEmail();
        ApiClient client = browser();
        client.post(AUTH + "/register", registration(email.toUpperCase())).expect(202);
        login(client, email, PASSWORD).expect(403, "EMAIL_NOT_VERIFIED");

        outbox.run();
        EmailMessage message = mail.to(email).getLast();
        assertThat(message.textBody()).contains("https://localhost:8443/verificar-correo#token=");
        String token = mail.lastToken(email);
        assertThat(jdbc.sql("SELECT count(*) FROM customer_action_tokens WHERE token_hash = ?")
                .param(token).query(Long.class).single()).isZero();

        client.post(AUTH + "/verify-email", Map.of("token", token)).expect(204);
        client.post(AUTH + "/verify-email", Map.of("token", token)).expect(400, "TOKEN_INVALID");
        login(client, email, PASSWORD).expect(204);
        ApiClient.Result me = client.get(ME).expect(200);
        assertThat(me.<String>json("$.email")).isEqualTo(email);
        assertThat(me.body()).doesNotContainIgnoringCase("hash").doesNotContainIgnoringCase("permission");
    }

    @Test
    void publicResponsesDoNotRevealWhetherAnAccountExists() {
        String existing = newEmail();
        verifiedCustomer(existing);
        String unknown = newEmail();
        ApiClient client = browser();
        for (String path : List.of("/register", "/resend-verification", "/forgot-password")) {
            Map<String, String> forExisting = path.equals("/register") ? registration(existing) : Map.of("email", existing);
            Map<String, String> forUnknown = path.equals("/register") ? registration(unknown) : Map.of("email", unknown);
            assertThat(client.post(AUTH + path, forExisting).expect(202).body())
                    .isEqualTo(client.post(AUTH + path, forUnknown).expect(202).body());
        }
        outbox.run();
        assertThat(mail.to(existing)).anySatisfy(m -> assertThat(m.subject()).startsWith("Ya tienes una cuenta"));
        // El registro repetido no tocó la cuenta existente.
        login(client, existing, PASSWORD).expect(204);
    }

    @Test
    void registeringAgainBeforeVerifyingInvalidatesTheFirstPasswordAndLink() {
        String email = newEmail();
        browser().post(AUTH + "/register",
                Map.of("name", "Otra persona", "email", email, "password", "contraseña del intruso")).expect(202);
        outbox.run();
        String firstToken = mail.lastToken(email);
        ApiClient owner = browser();
        owner.post(AUTH + "/register", registration(email)).expect(202);
        outbox.run();
        owner.post(AUTH + "/verify-email", Map.of("token", firstToken)).expect(400, "TOKEN_INVALID");
        owner.post(AUTH + "/verify-email", Map.of("token", mail.lastToken(email))).expect(204);
        login(browser(), email, "contraseña del intruso").expect(401);
        login(owner, email, PASSWORD).expect(204);
    }

    @Test
    void expiredTokensAreRejected() {
        String email = newEmail();
        ApiClient client = browser();
        client.post(AUTH + "/register", registration(email)).expect(202);
        outbox.run();
        jdbc.sql("""
                UPDATE customer_action_tokens SET expires_at = now() - interval '1 second'
                WHERE customer_id = (SELECT id FROM customers WHERE email = ?)
                """).param(email).update();
        client.post(AUTH + "/verify-email", Map.of("token", mail.lastToken(email))).expect(400, "TOKEN_INVALID");
    }

    @Test
    void aTokenCanOnlyBeConsumedOnceUnderConcurrency() throws Exception {
        String email = newEmail();
        browser().post(AUTH + "/register", registration(email)).expect(202);
        outbox.run();
        String token = mail.lastToken(email);
        Callable<Integer> attempt = () -> browser()
                .post(AUTH + "/verify-email", Map.of("token", token)).response().getStatus();
        try (var pool = Executors.newFixedThreadPool(4)) {
            List<Integer> statuses = pool.invokeAll(List.of(attempt, attempt, attempt, attempt)).stream().map(f -> {
                try {
                    return f.get();
                } catch (Exception ex) {
                    throw new IllegalStateException(ex);
                }
            }).toList();
            assertThat(statuses).containsOnlyOnce(204);
        }
    }

    @Test
    void passwordResetClosesSessionsAndDoesNotLogIn() {
        String email = newEmail();
        ApiClient oldSession = verifiedCustomer(email);
        ApiClient client = browser();
        client.post(AUTH + "/forgot-password", Map.of("email", email)).expect(202);
        outbox.run();
        String firstToken = mail.lastToken(email);
        client.post(AUTH + "/forgot-password", Map.of("email", email)).expect(202);
        outbox.run();
        String token = mail.lastToken(email);
        Map<String, String> body = Map.of("token", token, "newPassword", NEW_PASSWORD);

        // El segundo enlace anula el primero, y un token de restablecimiento no sirve para verificar.
        client.post(AUTH + "/reset-password", Map.of("token", firstToken, "newPassword", NEW_PASSWORD))
                .expect(400, "TOKEN_INVALID");
        client.post(AUTH + "/verify-email", Map.of("token", token)).expect(400, "TOKEN_INVALID");

        client.post(AUTH + "/reset-password", body).expect(204);
        client.get(ME).expect(401);
        oldSession.get(ME).expect(401);
        client.post(AUTH + "/reset-password", body).expect(400, "TOKEN_INVALID");
        login(client, email, PASSWORD).expect(401);
        login(client, email, NEW_PASSWORD).expect(204);
        outbox.run();
        assertThat(mail.to(email).getLast().subject()).startsWith("Cambiaste tu contraseña");
    }

    @Test
    void changingThePasswordKeepsOnlyTheCurrentSession() {
        String email = newEmail();
        ApiClient current = verifiedCustomer(email);
        ApiClient other = browser();
        login(other, email, PASSWORD).expect(204);
        current.put(ME + "/password", Map.of("currentPassword", "incorrecta", "newPassword", NEW_PASSWORD))
                .expect(400, "VALIDATION_ERROR");
        current.put(ME + "/password", Map.of("currentPassword", PASSWORD, "newPassword", NEW_PASSWORD)).expect(204);
        current.get(ME).expect(200);
        other.get(ME).expect(401);
    }

    @Test
    void disablingTheAccountEndsItsSessions() {
        String email = newEmail();
        ApiClient client = verifiedCustomer(email);
        jdbc.sql("UPDATE customers SET status = 'DISABLED' WHERE email = ?").param(email).update();
        client.get(ME).expect(401);
        login(client, email, PASSWORD).expect(403, "ACCOUNT_DISABLED");
        login(client, email, "incorrecta").expect(401, "INVALID_CREDENTIALS");
    }

    @Test
    void identitiesDoNotMix() {
        ApiClient customer = verifiedCustomer(newEmail());
        customer.get("/api/v1/auth/me").expect(403);
        TestUser user = createAdmin();
        // Iniciar sesión en el panel desde el mismo navegador reemplaza la identidad de cliente.
        customer.post("/api/v1/auth/login", Map.of("username", user.username(), "password", PASSWORD)).expect(200);
        customer.get(ME).expect(403);
        // Las credenciales de una identidad no sirven en la otra.
        login(browser(), user.username() + "@saludplena.test", PASSWORD).expect(401);
    }

    @Test
    void addressesBelongToTheirOwner() {
        ApiClient owner = verifiedCustomer(newEmail());
        ApiClient stranger = verifiedCustomer(newEmail());
        String id = owner.post(ADDRESSES, address("Casa", false)).expect(201).json("$.id");
        stranger.put(ADDRESSES + "/" + id, address("Robada", true)).expect(404, "NOT_FOUND");
        stranger.delete(ADDRESSES + "/" + id).expect(404, "NOT_FOUND");
        assertThat(stranger.get(ADDRESSES).expect(200).<List<Object>>json("$")).isEmpty();
        assertThat(owner.get(ADDRESSES).expect(200).<String>json("$[0].label")).isEqualTo("Casa");
        owner.delete(ADDRESSES + "/" + id).expect(204);
    }

    @Test
    void thereIsAtMostOneDefaultAddress() throws Exception {
        ApiClient client = verifiedCustomer(newEmail());
        assertThat(client.post(ADDRESSES, address("Casa", false)).expect(201).<Boolean>json("$.isDefault")).isTrue();
        String office = client.post(ADDRESSES, address("Oficina", false)).expect(201).json("$.id");
        client.put(ADDRESSES + "/" + office, address("Oficina", true)).expect(200);
        assertThat(client.get(ADDRESSES).<List<String>>json("$[?(@.isDefault == true)].label")).containsExactly("Oficina");

        Callable<Integer> add = () -> client.post(ADDRESSES, address("Simultánea", true)).response().getStatus();
        try (var pool = Executors.newFixedThreadPool(3)) {
            for (var result : pool.invokeAll(List.of(add, add, add))) {
                assertThat(result.get()).isEqualTo(201);
            }
        }
        assertThat(client.get(ADDRESSES).<List<String>>json("$[?(@.isDefault == true)].label")).hasSize(1);
        client.post(ADDRESSES, Map.of("label", "Incompleta", "isDefault", false)).expect(400, "VALIDATION_ERROR");
    }

    @Test
    void mailFailureDoesNotBreakRegistrationAndIsRetried() {
        mail.setDown(true);
        String email = newEmail();
        ApiClient client = browser();
        client.post(AUTH + "/register", registration(email)).expect(202);
        outbox.run();
        String pending = """
                SELECT status || ':' || attempt_count || ':' || (payload_ciphertext IS NOT NULL) FROM notification_outbox
                WHERE customer_id = (SELECT id FROM customers WHERE email = ?)
                """;
        assertThat(jdbc.sql(pending).param(email).query(String.class).single()).isEqualTo("PENDING:1:true");
        client.get("/api/v1/public/system/health").expect(200);

        mail.setDown(false);
        jdbc.sql("UPDATE notification_outbox SET next_attempt_at = now() WHERE status = 'PENDING'").update();
        outbox.run();
        assertThat(mail.to(email)).hasSize(1);
        // Al enviarse se borra el contenido cifrado.
        assertThat(jdbc.sql(pending).param(email).query(String.class).single()).isEqualTo("SENT:2:false");
    }

    @Test
    void emailRequestsPerAddressAreLimited() {
        String email = newEmail();
        for (int i = 0; i < 5; i++) {
            browser().post(AUTH + "/forgot-password", Map.of("email", email)).expect(202);
        }
        browser().post(AUTH + "/forgot-password", Map.of("email", email)).expect(429, "TOO_MANY_REQUESTS");
    }
}
