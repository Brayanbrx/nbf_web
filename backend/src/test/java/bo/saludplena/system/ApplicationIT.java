package bo.saludplena.system;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import bo.saludplena.support.PostgresIntegrationTest;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class ApplicationIT extends PostgresIntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcClient jdbc;

    @Test
    void healthReportsUpAndIsNotCached() throws Exception {
        mvc.perform(get("/api/v1/public/system/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().exists("X-Request-Id"));
    }

    @Test
    void unknownRouteReturnsProblemDetailsWithTraceId() throws Exception {
        MvcResult result = mvc.perform(get("/api/v1/public/no-existe"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.trace").doesNotExist())
                .andExpect(jsonPath("$.detail").value("El recurso solicitado no existe."))
                .andReturn();
        String requestId = result.getResponse().getHeader("X-Request-Id");
        assertThat(requestId).isNotBlank();
        assertThat(result.getResponse().getContentAsString()).contains("\"traceId\":\"" + requestId + "\"");
    }

    @Test
    void validIncomingRequestIdIsPropagated() throws Exception {
        mvc.perform(get("/api/v1/public/system/health").header("X-Request-Id", "prueba-1234-abcd"))
                .andExpect(header().string("X-Request-Id", "prueba-1234-abcd"));
    }

    @Test
    void invalidIncomingRequestIdIsReplaced() throws Exception {
        mvc.perform(get("/api/v1/public/system/health").header("X-Request-Id", "<script>"))
                .andExpect(header().string("X-Request-Id", org.hamcrest.Matchers.not("<script>")));
    }

    @Test
    void baselineMigrationCreatesSearchExtensions() {
        List<String> extensions = jdbc.sql("SELECT extname FROM pg_extension").query(String.class).list();
        assertThat(extensions).contains("pg_trgm", "unaccent");
        String unaccented = jdbc.sql("SELECT unaccent('Colágeno Ñandú')").query(String.class).single();
        assertThat(unaccented).isEqualTo("Colageno Nandu");
    }

    /** Genera el contrato OpenAPI 3.1; scripts/test lo copia a docs/api/openapi.yaml. */
    @Test
    void exportsOpenApiContract() throws Exception {
        String yaml = mvc.perform(get("/api/v3/api-docs.yaml"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(yaml).contains("openapi: 3.1").contains("title: Salud Plena API").contains("/api/v1/public/system/health");
        assertThat(yaml).doesNotContain("/api/v1/dev/");
        // Un DTO «Summary» genérico colisiona con los resúmenes de otros módulos en OpenAPI.
        assertThat(yaml).contains("/api/v1/admin/orders/summary:", "#/components/schemas/StoreSummary",
                "verifiedPayments:", "publishedProducts:");
        Path out = Path.of("target", "openapi", "openapi.yaml");
        Files.createDirectories(out.getParent());
        Files.writeString(out, yaml, StandardCharsets.UTF_8);
    }
}
