package bo.saludplena.shared;

import java.util.Arrays;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.flyway.autoconfigure.FlywayAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Import;

/**
 * Job {@code migration}: solo conexión y Flyway, sin web, JPA, seguridad ni tareas periódicas. Así no
 * necesita los secretos del backend. No lleva {@code @Configuration} para que la aplicación no lo escanee.
 */
@ImportAutoConfiguration({DataSourceAutoConfiguration.class, FlywayAutoConfiguration.class})
@Import(FlywayModeConfig.class)
public class MigrationJob {

    public static final String PROFILE = "migrate";

    public static boolean isRequested(String[] args) {
        String fromEnvironment = System.getenv("SPRING_PROFILES_ACTIVE");
        return PROFILE.equals(fromEnvironment)
                || Arrays.asList(args).contains("--spring.profiles.active=" + PROFILE);
    }

    /** Aplica las migraciones pendientes al arrancar el contexto y lo cierra. */
    public static void run(String[] args) {
        try (ConfigurableApplicationContext ignored = new SpringApplicationBuilder(MigrationJob.class)
                .web(WebApplicationType.NONE)
                .profiles(PROFILE)
                .run(args)) {
            // Flyway ya migró durante el arranque.
        }
    }
}
