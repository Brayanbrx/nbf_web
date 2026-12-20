package bo.saludplena.users;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiIntegrationTest;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;

/** Sesiones, CSRF, intentos y cambio obligatorio de contraseña del personal (REQ-SEC-01, 02, 04, 09). */
class AdminAuthIT extends ApiIntegrationTest {

    private static final String LOGIN = "/api/v1/auth/login";
    private static final String ME = "/api/v1/auth/me";
    private static final String NEW_PASSWORD = "otra frase larga distinta";

    private static Map<String, String> credentials(String username, String password) {
        return Map.of("username", username, "password", password);
    }

    @Test
    void mutationsWithoutCsrfTokenAreRejectedEvenForLogin() {
        TestUser user = createAdmin();
        browser().withoutCsrf().post(LOGIN, credentials(user.username(), PASSWORD)).expect(403, "CSRF_INVALID");
        loggedInAdmin(user).withoutCsrf().post("/api/v1/auth/logout", null).expect(403, "CSRF_INVALID");
    }

    @Test
    void loginOpensAHardenedSessionAndRenewsTheCsrfToken() {
        TestUser user = createAdmin();
        ApiClient client = browser();
        String csrfBefore = client.cookie("XSRF-TOKEN").getValue();

        ApiClient.Result login = client.post(LOGIN, credentials(user.username().toUpperCase(), PASSWORD)).expect(200);

        assertThat(login.<String>json("$.roleName")).isEqualTo("Administrador del sistema");
        assertThat(login.<List<String>>json("$.permissions")).contains("users.create", "brands.pricing.update");
        assertThat(login.body()).doesNotContainIgnoringCase("hash");
        assertThat(client.cookie("XSRF-TOKEN").getValue()).isNotEqualTo(csrfBefore);
        assertThat(login.response().getHeaders(HttpHeaders.SET_COOKIE))
                .anySatisfy(cookie -> assertThat(cookie).startsWith("__Host-SESSION=")
                        .contains("HttpOnly", "Secure", "SameSite=Lax", "Path=/").doesNotContain("Domain"));
        assertThat(login.response().getHeader(HttpHeaders.CACHE_CONTROL)).contains("no-store");
        client.get(ME).expect(200);
    }

    @Test
    void loginAcceptsEmailAndReplacesThePreviousSession() {
        TestUser user = createAdmin();
        ApiClient client = loggedInAdmin(user);
        var firstSession = client.cookie("__Host-SESSION");
        client.post(LOGIN, credentials(user.username() + "@saludplena.test", PASSWORD)).expect(200);
        assertThat(client.cookie("__Host-SESSION").getValue()).isNotEqualTo(firstSession.getValue());

        ApiClient oldSession = browser();
        oldSession.setCookie(firstSession);
        oldSession.get(ME).expect(401, "UNAUTHENTICATED");
    }

    @Test
    void simultaneousLoginsOfTheSameUserDoNotConflict() throws Exception {
        TestUser user = createAdmin();
        Callable<Integer> login = () -> browser()
                .post(LOGIN, credentials(user.username(), PASSWORD)).response().getStatus();
        try (var pool = Executors.newFixedThreadPool(6)) {
            for (var result : pool.invokeAll(Collections.nCopies(6, login))) {
                assertThat(result.get()).isEqualTo(200);
            }
        }
        assertThat(version("users", user.id())).isZero();
    }

    @Test
    void failuresAreIndistinguishable() {
        TestUser user = createAdmin();
        TestUser disabled = createAdmin();
        jdbc.sql("UPDATE users SET enabled = FALSE WHERE id = ?").param(disabled.id()).update();
        String wrong = browser().post(LOGIN, credentials(user.username(), "incorrecta")).expect(401).json("$.detail");
        String unknown = browser().post(LOGIN, credentials("no-existe", PASSWORD)).expect(401).json("$.detail");
        String off = browser().post(LOGIN, credentials(disabled.username(), PASSWORD)).expect(401).json("$.detail");
        assertThat(List.of(unknown, off)).containsOnly(wrong);
    }

    @Test
    void repeatedFailuresOnOneAccountAreLimitedFromAnyIp() {
        TestUser user = createAdmin();
        for (int i = 0; i < 10; i++) {
            browser().post(LOGIN, credentials(user.username(), "incorrecta")).expect(401);
        }
        browser().post(LOGIN, credentials(user.username(), PASSWORD)).expect(429, "TOO_MANY_REQUESTS");
    }

    @Test
    void logoutInvalidatesTheSessionOnTheServer() {
        ApiClient client = loggedInAdmin(createAdmin());
        var session = client.cookie("__Host-SESSION");
        client.post("/api/v1/auth/logout", null).expect(204);
        client.setCookie(session);
        client.get(ME).expect(401);
    }

    @Test
    void temporaryPasswordMustBeChangedBeforeUsingThePanel() {
        TestUser user = createAdmin();
        jdbc.sql("UPDATE users SET must_change_password = TRUE WHERE id = ?").param(user.id()).update();
        ApiClient client = browser();
        ApiClient.Result login = client.post(LOGIN, credentials(user.username(), PASSWORD)).expect(200);
        assertThat(login.<Boolean>json("$.mustChangePassword")).isTrue();
        assertThat(login.<List<String>>json("$.permissions")).isEmpty();
        client.get("/api/v1/admin/users").expect(403, "PASSWORD_CHANGE_REQUIRED");

        client.put("/api/v1/auth/password", Map.of("currentPassword", PASSWORD, "newPassword", "corta"))
                .expect(400, "VALIDATION_ERROR");
        client.put("/api/v1/auth/password", Map.of("currentPassword", PASSWORD, "newPassword", PASSWORD))
                .expect(400, "VALIDATION_ERROR");
        client.put("/api/v1/auth/password", Map.of("currentPassword", PASSWORD, "newPassword", NEW_PASSWORD))
                .expect(204);
        client.get("/api/v1/admin/users").expect(200);
    }

    @Test
    void expiredTemporaryPasswordNoLongerWorks() {
        TestUser user = createAdmin();
        jdbc.sql("UPDATE users SET must_change_password = TRUE, temp_password_expires_at = now() - interval '1 minute' "
                + "WHERE id = ?").param(user.id()).update();
        browser().post(LOGIN, credentials(user.username(), PASSWORD)).expect(401, "INVALID_CREDENTIALS");
    }

    @Test
    void changingThePasswordClosesTheOtherSessions() {
        TestUser user = createAdmin();
        ApiClient current = loggedInAdmin(user);
        ApiClient other = loggedInAdmin(user);
        current.put("/api/v1/auth/password", Map.of("currentPassword", PASSWORD, "newPassword", NEW_PASSWORD))
                .expect(204);
        current.get(ME).expect(200);
        other.get(ME).expect(401);
        browser().post(LOGIN, credentials(user.username(), PASSWORD)).expect(401);
    }

    @Test
    void absoluteLimitEndsTheSessionEvenIfItIsActive() {
        TestUser user = createAdmin();
        ApiClient client = loggedInAdmin(user);
        // Serializa la hora como lo hace la sesión (cadena) y la atrasa más de 8 horas.
        byte[] old = new org.springframework.core.serializer.support.SerializingConverter()
                .convert(java.time.Instant.now().minus(java.time.Duration.ofHours(9)).toString());
        int updated = jdbc.sql("""
                UPDATE spring_session_attributes SET attribute_bytes = ?
                WHERE attribute_name = 'sp.authenticatedAt' AND session_primary_id IN
                      (SELECT primary_id FROM spring_session WHERE principal_name = ?)
                """).params(old, "ADMIN:" + user.id()).update();
        assertThat(updated).isEqualTo(1);
        client.get(ME).expect(401);
    }

    @Test
    void loginIsAuditedWithoutSecrets() {
        TestUser user = createAdmin();
        browser().post(LOGIN, credentials(user.username(), "clave-incorrecta-xyz")).expect(401);
        loggedInAdmin(user);
        List<String> actions = jdbc.sql("SELECT action FROM audit_logs WHERE actor_id = ? ORDER BY id")
                .param(user.id()).query(String.class).list();
        assertThat(actions).containsExactly("auth.login_failed", "auth.login");
        assertThat(jdbc.sql("SELECT count(*) FROM audit_logs WHERE changes::text LIKE '%clave-incorrecta%'")
                .query(Long.class).single()).isZero();
    }
}
