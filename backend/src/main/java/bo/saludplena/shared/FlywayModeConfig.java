package bo.saludplena.shared;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.flyway.autoconfigure.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * En ejecución normal el backend NO migra: solo valida que el esquema coincide con las migraciones
 * incluidas (si hay migraciones pendientes o modificadas, el arranque falla y el contenedor no queda
 * "ready"). Las migraciones las aplica el job {@code migration} con el usuario DDL.
 * Las pruebas de integración usan {@code saludplena.flyway.mode=migrate} sobre una base desechable.
 */
@Configuration(proxyBeanMethods = false)
class FlywayModeConfig {

    @Bean
    FlywayMigrationStrategy flywayMigrationStrategy(@Value("${saludplena.flyway.mode:validate}") String mode) {
        return flyway -> {
            switch (mode) {
                case "validate" -> flyway.validate();
                case "migrate" -> flyway.migrate();
                default -> throw new IllegalStateException("saludplena.flyway.mode no válido: " + mode);
            }
        };
    }
}
