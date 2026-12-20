package bo.saludplena.users;

import bo.saludplena.shared.web.PageResponse;
import bo.saludplena.users.UserAdminService.UserView;
import bo.saludplena.users.UserAdminService.UserWithPassword;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/users")
@Tag(name = "Usuarios del panel")
class UserAdminController {

    record CreateUserRequest(
            @NotBlank @Pattern(regexp = "^[A-Za-z0-9][A-Za-z0-9._-]{2,49}$",
                    message = "Usa de 3 a 50 letras, números, puntos o guiones.") String username,
            @NotBlank @Email(message = "Escribe un correo válido.") @Size(max = 254) String email,
            @NotBlank @Size(max = 120) String fullName,
            @NotNull UUID roleId,
            @Size(max = 128) String currentPassword) {
    }

    record UpdateUserRequest(
            @NotBlank @Size(max = 120) String fullName,
            @NotBlank @Email(message = "Escribe un correo válido.") @Size(max = 254) String email,
            @NotNull Integer version) {
    }

    record AssignRoleRequest(@NotNull UUID roleId, @NotNull Integer version,
            @Size(max = 128) String currentPassword) {
    }

    record UserStatusRequest(@NotNull Boolean enabled, @NotNull Integer version) {
    }

    private final UserAdminService users;

    UserAdminController(UserAdminService users) {
        this.users = users;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('users.read')")
    @Operation(summary = "Listar usuarios del panel")
    PageResponse<UserView> list(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = PageResponse.DEFAULT_SIZE) int size) {
        return users.search(q, page, size);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('users.read')")
    @Operation(summary = "Consultar un usuario")
    UserView get(@PathVariable UUID id) {
        return users.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('users.create') and hasAuthority('users.assign_role')")
    @Operation(summary = "Crear un usuario; devuelve una contraseña temporal que solo se muestra una vez")
    UserWithPassword create(@Valid @RequestBody CreateUserRequest body) {
        return users.create(body.username(), body.email(), body.fullName(), body.roleId(), body.currentPassword());
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('users.update')")
    @Operation(summary = "Editar nombre y correo")
    UserView update(@PathVariable UUID id, @Valid @RequestBody UpdateUserRequest body) {
        return users.update(id, body.fullName(), body.email(), body.version());
    }

    @PutMapping("/{id}/role")
    @PreAuthorize("hasAuthority('users.assign_role')")
    @Operation(summary = "Asignar rol; el de administrador del sistema exige confirmar la contraseña propia")
    UserView assignRole(@PathVariable UUID id, @Valid @RequestBody AssignRoleRequest body) {
        return users.assignRole(id, body.roleId(), body.version(), body.currentPassword());
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAuthority('users.disable')")
    @Operation(summary = "Activar o desactivar; desactivar cierra sus sesiones")
    UserView setStatus(@PathVariable UUID id, @Valid @RequestBody UserStatusRequest body) {
        return users.setEnabled(id, body.enabled(), body.version());
    }

    @PostMapping("/{id}/reset-password")
    @PreAuthorize("hasAuthority('users.reset_password')")
    @Operation(summary = "Generar una contraseña temporal válida 24 horas y cerrar sus sesiones")
    UserWithPassword resetPassword(@PathVariable UUID id) {
        return users.resetPassword(id);
    }

    @PostMapping("/{id}/revoke-sessions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('users.disable')")
    @Operation(summary = "Cerrar todas las sesiones del usuario")
    void revokeSessions(@PathVariable UUID id) {
        users.revokeSessions(id);
    }
}
