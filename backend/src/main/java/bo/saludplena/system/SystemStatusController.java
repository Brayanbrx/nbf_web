package bo.saludplena.system;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.dao.DataAccessException;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Estado público y no sensible: confirma que la API responde y puede leer la base de datos. */
@RestController
@RequestMapping("/api/v1/public/system")
@Tag(name = "Sistema")
class SystemStatusController {

    private final JdbcClient jdbc;

    SystemStatusController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/health")
    @Operation(summary = "Estado de la API", description = "UP si la API responde y la base de datos es accesible.")
    ResponseEntity<SystemHealthResponse> health() {
        try {
            jdbc.sql("SELECT value FROM app_info WHERE key = 'schema_baseline'").query(String.class).single();
        } catch (DataAccessException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Servicio no disponible", ex);
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new SystemHealthResponse("UP"));
    }

    record SystemHealthResponse(String status) {}
}
