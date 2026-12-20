package bo.saludplena.customers;

import bo.saludplena.customers.CustomerAdminService.CustomerDetail;
import bo.saludplena.customers.CustomerAdminService.CustomerRow;
import bo.saludplena.shared.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/customers")
@Tag(name = "Clientes (panel)")
class CustomerAdminController {
    record CustomerSearch(@NotNull @Size(max = 254) String query) {
    }

    record CustomerStatusRequest(@NotNull Boolean enabled, @NotNull Integer version) {
    }

    record EraseRequest(@Size(max = 200) String currentPassword, @NotNull Integer version) {
    }

    private final CustomerAdminService customers;

    CustomerAdminController(CustomerAdminService customers) {
        this.customers = customers;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('customers.read')")
    @Operation(summary = "Listar cuentas por estado, de la más reciente a la más antigua")
    PageResponse<CustomerRow> list(@RequestParam(required = false) CustomerStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = PageResponse.DEFAULT_SIZE) int size) {
        return customers.search("", status, page, size);
    }

    // Nombre y correo viajan en el cuerpo para que no queden en las URL del gateway.
    @PostMapping("/search")
    @PreAuthorize("hasAuthority('customers.read')")
    @Operation(summary = "Buscar clientes por nombre o correo")
    PageResponse<CustomerRow> search(@Valid @RequestBody CustomerSearch body,
            @RequestParam(required = false) CustomerStatus status, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = PageResponse.DEFAULT_SIZE) int size) {
        return customers.search(body.query(), status, page, size);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('customers.read')")
    @Operation(summary = "Consultar la cuenta de un cliente")
    CustomerDetail detail(@PathVariable UUID id) {
        return customers.detail(id);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAuthority('customers.read') and hasAuthority('customers.disable')")
    @Operation(summary = "Desactivar o reactivar una cuenta sin modificar pedidos")
    CustomerDetail setEnabled(@PathVariable UUID id, @Valid @RequestBody CustomerStatusRequest body) {
        return customers.setEnabled(id, body.enabled(), body.version());
    }

    @PostMapping("/{id}/erase")
    @PreAuthorize("hasAuthority('customers.read') and hasAuthority('customers.disable')")
    @Operation(summary = "Borrar los datos personales de una cuenta desactivada. No se puede deshacer")
    CustomerDetail erase(@PathVariable UUID id, @Valid @RequestBody EraseRequest body) {
        return customers.erase(id, body.currentPassword(), body.version());
    }
}
