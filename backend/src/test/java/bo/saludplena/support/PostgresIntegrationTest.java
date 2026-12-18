package bo.saludplena.support;

import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Base de las pruebas de integración contra PostgreSQL 18 real.
 *
 * <ul>
 *   <li>Si existe {@code TEST_DB_URL} (lo define {@code scripts/test} con la base desechable de
 *       {@code compose.test.yaml}), se usa esa base. No requiere acceso al socket de Docker.</li>
 *   <li>Si no, se levanta un contenedor con Testcontainers (para quien ejecute las pruebas en un
 *       entorno con Docker disponible).</li>
 * </ul>
 */
@ActiveProfiles("test")
public abstract class PostgresIntegrationTest {

    /** Misma imagen que compose.yaml; el digest se fija allí. */
    private static final String POSTGRES_IMAGE = "postgres:18.7-trixie";
    private static PostgreSQLContainer container;

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) {
        String externalUrl = System.getenv("TEST_DB_URL");
        if (externalUrl != null && !externalUrl.isBlank()) {
            registry.add("spring.datasource.url", () -> externalUrl);
            registry.add("spring.datasource.username", () -> System.getenv("TEST_DB_USER"));
            registry.add("spring.datasource.password", () -> System.getenv("TEST_DB_PASSWORD"));
            return;
        }
        synchronized (PostgresIntegrationTest.class) {
            if (container == null) {
                container = new PostgreSQLContainer(POSTGRES_IMAGE);
                container.start();
            }
        }
        registry.add("spring.datasource.url", container::getJdbcUrl);
        registry.add("spring.datasource.username", container::getUsername);
        registry.add("spring.datasource.password", container::getPassword);
    }
}
