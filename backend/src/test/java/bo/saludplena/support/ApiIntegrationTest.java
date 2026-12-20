package bo.saludplena.support;

import bo.saludplena.notifications.OutboxTestDriver;
import bo.saludplena.security.PasswordHasher;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;

/** Base de las pruebas de API: cliente con cookies y CSRF, cuentas de prueba y correo capturado. */
@SpringBootTest
@AutoConfigureMockMvc
@Import({ApiIntegrationTest.Config.class, OutboxTestDriver.class})
public abstract class ApiIntegrationTest extends PostgresIntegrationTest {

    public static final UUID PROTECTED_ROLE = UUID.fromString("00000000-0000-4000-8000-000000000001");
    public static final String PASSWORD = "una frase larga de prueba";

    @TestConfiguration(proxyBeanMethods = false)
    static class Config {

        @Bean
        @Primary
        RecordingEmailSender recordingEmailSender() {
            return new RecordingEmailSender();
        }
    }

    public record TestUser(UUID id, String username) {
    }

    @Autowired
    protected MockMvc mvc;
    @Autowired
    protected JdbcClient jdbc;
    @Autowired
    protected PasswordHasher passwords;
    @Autowired
    protected RecordingEmailSender mail;
    @Autowired
    protected OutboxTestDriver outbox;

    /** Navegador nuevo: sin cookies y con su propia IP. */
    protected ApiClient browser() {
        return new ApiClient(mvc);
    }

    protected ApiClient loggedInAdmin(TestUser user) {
        ApiClient client = browser();
        client.post("/api/v1/auth/login", java.util.Map.of("username", user.username(), "password", PASSWORD))
                .expect(200);
        return client;
    }

    /** Cliente con el correo ya confirmado y la sesión abierta. */
    protected ApiClient loggedInCustomer() {
        String email = "c" + UUID.randomUUID() + "@saludplena.test";
        jdbc.sql("""
                INSERT INTO customers (id, name, email, password_hash, status, email_verified_at)
                VALUES (gen_random_uuid(), 'Cliente', ?, ?, 'ACTIVE', now())
                """).params(email, passwords.hash(PASSWORD)).update();
        ApiClient client = browser();
        client.post("/api/v1/customer/auth/login", java.util.Map.of("email", email, "password", PASSWORD)).expect(204);
        return client;
    }

    protected TestUser createAdmin() {
        return createUser(PROTECTED_ROLE);
    }

    protected TestUser createUserWith(String... permissions) {
        return createUser(createRole(permissions));
    }

    protected TestUser createUser(UUID roleId) {
        UUID id = UUID.randomUUID();
        String username = "u" + id.toString().replace("-", "").substring(0, 20);
        jdbc.sql("""
                INSERT INTO users (id, username, email, full_name, password_hash, role_id, must_change_password)
                VALUES (?, ?, ?, 'Persona de prueba', ?, ?, FALSE)
                """).params(id, username, username + "@saludplena.test", passwords.hash(PASSWORD), roleId).update();
        return new TestUser(id, username);
    }

    protected UUID createRole(String... permissions) {
        UUID id = UUID.randomUUID();
        jdbc.sql("INSERT INTO roles (id, name) VALUES (?, ?)").params(id, "Rol " + id).update();
        for (String permission : Set.of(permissions)) {
            jdbc.sql("INSERT INTO role_permissions (role_id, permission_code) VALUES (?, ?)")
                    .params(id, permission).update();
        }
        return id;
    }

    protected int version(String table, UUID id) {
        return jdbc.sql("SELECT version FROM " + table + " WHERE id = ?").param(id).query(Integer.class).single();
    }
}
