package bo.saludplena.backups;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalTime;
import java.util.UUID;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/backups")
@Tag(name = "Respaldos")
class BackupController {

    private static final String DAILY = "Escribe un número de días entre 1 y 60.";
    private static final String WEEKLY = "Escribe un número de semanas entre 0 y 52.";
    private static final String DAYS = "Escribe un número de días entre 1 y 365.";

    record ScheduleRequest(
            @NotNull Boolean dailyEnabled,
            @NotNull(message = "Elige una hora.") LocalTime dailyAt,
            @NotNull(message = DAILY) @Min(value = 1, message = DAILY) @Max(value = 60, message = DAILY)
            Integer keepDaily,
            @NotNull(message = WEEKLY) @Min(value = 0, message = WEEKLY) @Max(value = 52, message = WEEKLY)
            Integer keepWeekly,
            @NotNull(message = DAYS) @Min(value = 1, message = DAYS) @Max(value = 365, message = DAYS)
            Integer keepDays,
            @NotNull Integer version) {
    }

    record RestoreBody(@Size(max = 128) String currentPassword) {
    }

    private final BackupService backups;

    BackupController(BackupService backups) {
        this.backups = backups;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('backups.read')")
    @Operation(summary = "Respaldos del más nuevo al más antiguo y restauración pedida")
    BackupService.Overview list(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return backups.overview(page, size);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.ACCEPTED)
    @PreAuthorize("hasAuthority('backups.create')")
    @Operation(summary = "Pedir un respaldo; lo crea el servicio de operaciones en unos segundos")
    BackupService.Backup create() {
        return backups.request();
    }

    @GetMapping("/{id}/download")
    @PreAuthorize("hasAuthority('backups.download')")
    @Operation(summary = "Descargar un respaldo; incluye datos de clientes y queda en la auditoría")
    ResponseEntity<Resource> download(@PathVariable UUID id) {
        var download = backups.download(id);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("application/zip"))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(download.fileName()).build().toString())
                .body(new FileSystemResource(download.file()));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @PreAuthorize("hasAuthority('backups.delete')")
    @Operation(summary = "Eliminar un respaldo; el archivo lo borra el servicio de operaciones en unos segundos")
    void delete(@PathVariable UUID id) {
        backups.delete(id);
    }

    @GetMapping("/schedule")
    @PreAuthorize("hasAuthority('backups.read')")
    @Operation(summary = "Hora del respaldo diario y cuánto se conserva")
    BackupService.Schedule schedule() {
        return backups.schedule();
    }

    @PutMapping("/schedule")
    @PreAuthorize("hasAuthority('backups.schedule')")
    @Operation(summary = "Cambiar el respaldo diario; la hora es la de Bolivia")
    BackupService.Schedule changeSchedule(@Valid @RequestBody ScheduleRequest body) {
        return backups.changeSchedule(new BackupService.Schedule(body.dailyEnabled(), body.dailyAt(), body.keepDaily(),
                body.keepWeekly(), body.keepDays(), body.version()));
    }

    @PostMapping("/{id}/restore-requests")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('backups.restore')")
    @Operation(summary = "Pedir una restauración; la ejecuta quien opera el servidor. Pide la contraseña")
    BackupService.RestoreRequest requestRestore(@PathVariable UUID id, @Valid @RequestBody RestoreBody body) {
        return backups.requestRestore(id, body.currentPassword());
    }

    @DeleteMapping("/restore-requests/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('backups.restore')")
    @Operation(summary = "Cancelar una restauración pedida")
    void cancelRestore(@PathVariable UUID id) {
        backups.cancelRestore(id);
    }
}
