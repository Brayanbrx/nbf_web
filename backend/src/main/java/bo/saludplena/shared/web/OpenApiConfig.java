package bo.saludplena.shared.web;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.servers.Server;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Metadatos del contrato OpenAPI 3.1 publicado en docs/api/openapi.yaml. */
@Configuration(proxyBeanMethods = false)
class OpenApiConfig {

    @Bean
    OpenAPI saludPlenaOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("Salud Plena API")
                        .version("v1")
                        .description("API REST de Salud Plena. Errores en application/problem+json (RFC 9457) "
                                + "con code, detail, fieldErrors y traceId. Importes como string decimal en BOB."))
                // Mismo origen: el gateway publica la API bajo /api en el dominio del sitio.
                .servers(List.of(new Server().url("/").description("Mismo origen que el sitio")));
    }
}
