package bo.saludplena.users;

import bo.saludplena.users.RoleAdminService.RoleView;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
@Tag(name = "Roles y permisos")
class RoleAdminController {

    record CreateRoleRequest(
            @NotBlank @Size(max = 80) String name,
            @Size(max = 300) String description,
            @NotNull @Size(max = 200) Set<@NotBlank String> permissions) {
    }

    record UpdateRoleRequest(
            @NotBlank @Size(max = 80) String name,
            @Size(max = 300) String description,
            @NotNull Boolean enabled,
            @NotNull Integer version) {
    }

    record RolePermissionsRequest(
            @NotNull @Size(max = 200) Set<@NotBlank String> permissions, @NotNull Integer version) {
    }

    record PermissionView(String code, String module, String description) {
    }

    private final RoleAdminService roles;
    private final PermissionCatalog catalog;

    RoleAdminController(RoleAdminService roles, PermissionCatalog catalog) {
        this.roles = roles;
        this.catalog = catalog;
    }

    @GetMapping("/roles")
    @PreAuthorize("hasAuthority('roles.read')")
    @Operation(summary = "Listar roles con sus permisos y número de usuarios")
    List<RoleView> list() {
        return roles.list();
    }

    @GetMapping("/roles/{id}")
    @PreAuthorize("hasAuthority('roles.read')")
    @Operation(summary = "Consultar un rol")
    RoleView get(@PathVariable UUID id) {
        return roles.get(id);
    }

    @PostMapping("/roles")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('roles.create')")
    @Operation(summary = "Crear un rol personalizado")
    RoleView create(@Valid @RequestBody CreateRoleRequest body) {
        return roles.create(body.name(), body.description(), body.permissions());
    }

    @PutMapping("/roles/{id}")
    @PreAuthorize("hasAuthority('roles.update')")
    @Operation(summary = "Editar nombre, descripción y estado")
    RoleView update(@PathVariable UUID id, @Valid @RequestBody UpdateRoleRequest body) {
        return roles.update(id, body.name(), body.description(), body.enabled(), body.version());
    }

    @PutMapping("/roles/{id}/permissions")
    @PreAuthorize("hasAuthority('roles.assign_permissions')")
    @Operation(summary = "Reemplazar los permisos de un rol")
    RoleView setPermissions(@PathVariable UUID id, @Valid @RequestBody RolePermissionsRequest body) {
        return roles.setPermissions(id, body.permissions(), body.version());
    }

    @DeleteMapping("/roles/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('roles.delete')")
    @Operation(summary = "Eliminar un rol sin usuarios")
    void delete(@PathVariable UUID id) {
        roles.delete(id);
    }

    @GetMapping("/permissions")
    @PreAuthorize("hasAuthority('permissions.read')")
    @Operation(summary = "Catálogo de permisos del sistema")
    List<PermissionView> permissions() {
        return catalog.all().stream()
                .map(p -> new PermissionView(p.code(), p.module(), p.description()))
                .toList();
    }
}
