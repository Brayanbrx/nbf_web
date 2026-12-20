package bo.saludplena.orders;

import bo.saludplena.media.MediaService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/settings")
@Tag(name = "Contenido y ajustes")
class OrderSettingsController {

    private static final String HOURS = "Escribe un número de horas entre 1 y 720.";
    private static final String DAYS = "Escribe un número de días entre 1 y 90.";
    private static final String QUANTITY = "Escribe una cantidad entre 1 y 999.";
    private static final String PRODUCTS = "Escribe una cantidad entre 1 y 100.";

    record UpdateRequest(
            @NotNull(message = HOURS) @Min(value = 1, message = HOURS) @Max(value = 720, message = HOURS)
            Integer requestHours,
            @NotNull(message = HOURS) @Min(value = 1, message = HOURS) @Max(value = 720, message = HOURS)
            Integer quoteHours,
            @NotNull(message = HOURS) @Min(value = 1, message = HOURS) @Max(value = 720, message = HOURS)
            Integer paymentHours,
            @NotNull(message = DAYS) @Min(value = 1, message = DAYS) @Max(value = 90, message = DAYS)
            Integer accessDays,
            @NotNull(message = QUANTITY) @Min(value = 1, message = QUANTITY)
            @Max(value = OrderLine.MAX_QUANTITY, message = QUANTITY) Integer maxQuantity,
            @NotNull(message = PRODUCTS) @Min(value = 1, message = PRODUCTS)
            @Max(value = OrderLine.MAX_LINES, message = PRODUCTS) Integer maxProducts,
            @NotNull Boolean nameRequired,
            @NotNull Boolean phoneRequired,
            @NotNull Boolean cashEnabled,
            @Size(max = 300) String cashNote,
            @NotNull Integer version) {

        OrderSettings.Values values() {
            return new OrderSettings.Values(requestHours, quoteHours, paymentHours, accessDays, maxQuantity,
                    maxProducts, nameRequired, phoneRequired, cashEnabled,
                    cashNote == null || cashNote.isBlank() ? null : cashNote.strip());
        }
    }

    record QrRequest(@NotNull UUID imageId, @Size(max = 128) String currentPassword, @NotNull Integer version) {
    }

    private final OrderSettingsService settings;

    OrderSettingsController(OrderSettingsService settings) {
        this.settings = settings;
    }

    @GetMapping("/orders")
    @PreAuthorize("hasAuthority('settings.read')")
    @Operation(summary = "Plazos, límites, datos obligatorios y pago en efectivo de los pedidos")
    OrderSettingsService.View get() {
        return settings.view();
    }

    @PutMapping("/orders")
    @PreAuthorize("hasAuthority('settings.update')")
    @Operation(summary = "Cambiar las reglas de los pedidos; los plazos ya fijados no cambian")
    OrderSettingsService.View update(@Valid @RequestBody UpdateRequest body) {
        return settings.update(body.values(), body.version());
    }

    @GetMapping("/qr")
    @PreAuthorize("hasAuthority('settings.read')")
    @Operation(summary = "Imagen del QR de cobro vigente")
    ResponseEntity<byte[]> qr() {
        return image(settings.qr());
    }

    @PutMapping("/qr")
    @PreAuthorize("hasAuthority('settings.qr.update')")
    @Operation(summary = "Cambiar el QR de cobro; pide la contraseña de quien lo cambia")
    OrderSettingsService.View changeQr(@Valid @RequestBody QrRequest body) {
        return settings.changeQr(body.imageId(), body.currentPassword(), body.version());
    }

    /** Va con el {@code no-store} de toda la API: no queda copia en el navegador ni en el camino. */
    static ResponseEntity<byte[]> image(MediaService.Original file) {
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(file.mimeType())).body(file.content());
    }
}
