package bo.saludplena.users;

import bo.saludplena.audit.AuditService;
import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.shared.web.ApiException;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Roles personalizados. Los nombres son libres; los permisos salen del catálogo del sistema. */
@Service
class RoleAdminService {

    private static final UUID NONE = new UUID(0, 0);

    record RoleView(UUID id, String name, String description, boolean protectedRole, boolean enabled,
            List<String> permissions, long userCount, int version) {
    }

    private final RoleRepository roles;
    private final UserRepository users;
    private final PermissionCatalog catalog;
    private final RolePolicy policy;
    private final AuditService audit;

    RoleAdminService(RoleRepository roles, UserRepository users, PermissionCatalog catalog, RolePolicy policy,
            AuditService audit) {
        this.roles = roles;
        this.users = users;
        this.catalog = catalog;
        this.policy = policy;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<RoleView> list() {
        Map<UUID, Long> counts = users.countPerRole().stream().collect(Collectors.toMap(
                UserRepository.RoleCount::getRoleId, UserRepository.RoleCount::getTotal));
        return roles.findAllSorted().stream()
                .map(role -> view(role, counts.getOrDefault(role.id(), 0L)))
                .toList();
    }

    @Transactional(readOnly = true)
    public RoleView get(UUID id) {
        return view(find(id));
    }

    @Transactional
    public RoleView create(String name, String description, Set<String> permissions) {
        requireNameFree(name.strip(), NONE);
        requireKnown(permissions);
        if (!permissions.isEmpty() && !CurrentPrincipal.permissions().contains("roles.assign_permissions")) {
            throw ApiException.forbidden("FORBIDDEN", "No tienes permiso para asignar permisos a un rol.");
        }
        policy.requireOwned(permissions);
        Role role = roles.saveAndFlush(new Role(name.strip(), blankToNull(description), permissions));
        audit.record("role.created", "role", role.id(),
                Map.of("name", role.name(), "permissions", sorted(permissions)));
        return view(role);
    }

    @Transactional
    public RoleView update(UUID id, String name, String description, boolean enabled, int version) {
        Role role = findEditable(id, version);
        policy.requireCanManage(role);
        requireNameFree(name.strip(), id);
        if (!enabled && policy.operator().role().id().equals(id)) {
            throw ApiException.conflict("SELF_CHANGE_NOT_ALLOWED", "No puedes desactivar tu propio rol.");
        }
        Map<String, Object> changes = Map.of(
                "name", Map.of("before", role.name(), "after", name.strip()),
                "enabled", Map.of("before", role.enabled(), "after", enabled));
        role.edit(name.strip(), blankToNull(description), enabled);
        roles.flush();
        audit.record("role.updated", "role", id, changes);
        return view(role);
    }

    /** Solo se exige poseer los permisos que cambian: se conservan los que el operador no puede tocar. */
    @Transactional
    public RoleView setPermissions(UUID id, Set<String> permissions, int version) {
        Role role = findEditable(id, version);
        requireKnown(permissions);
        Set<String> added = new HashSet<>(permissions);
        added.removeAll(role.assignedPermissions());
        Set<String> removed = new HashSet<>(role.assignedPermissions());
        removed.removeAll(permissions);
        policy.requireOwned(added);
        policy.requireOwned(removed);
        if (!added.isEmpty() || !removed.isEmpty()) {
            role.replacePermissions(permissions);
            roles.flush();
            audit.record("role.permissions_changed", "role", id,
                    Map.of("added", sorted(added), "removed", sorted(removed)));
        }
        return view(role);
    }

    @Transactional
    public void delete(UUID id) {
        Role role = find(id);
        requireNotProtected(role);
        policy.requireCanManage(role);
        if (users.countByRole(id) > 0) {
            throw ApiException.conflict("ROLE_IN_USE",
                    "El rol tiene usuarios. Asígnales otro rol antes de eliminarlo.");
        }
        roles.delete(role);
        roles.flush();
        audit.record("role.deleted", "role", id, Map.of("name", role.name()));
    }

    private Role findEditable(UUID id, int version) {
        Role role = find(id);
        requireNotProtected(role);
        if (role.version() != version) {
            throw ApiException.staleVersion();
        }
        return role;
    }

    private Role find(UUID id) {
        return roles.findById(id).orElseThrow(ApiException::notFound);
    }

    private static void requireNotProtected(Role role) {
        if (role.isProtected()) {
            throw ApiException.forbidden("PROTECTED_ROLE", "El rol de administrador del sistema no se puede cambiar.");
        }
    }

    private void requireNameFree(String name, UUID excludedId) {
        if (roles.existsByName(name, excludedId)) {
            throw ApiException.conflict("ROLE_NAME_TAKEN", "Ya existe un rol con ese nombre.");
        }
    }

    private void requireKnown(Set<String> permissions) {
        if (!catalog.codes().containsAll(permissions)) {
            throw ApiException.invalidField("permissions", "Hay permisos que no existen en el sistema.");
        }
    }

    private RoleView view(Role role) {
        return view(role, users.countByRole(role.id()));
    }

    private RoleView view(Role role, long userCount) {
        return new RoleView(role.id(), role.name(), role.description(), role.isProtected(), role.enabled(),
                sorted(policy.effectivePermissions(role)), userCount, role.version());
    }

    private static List<String> sorted(Set<String> permissions) {
        return permissions.stream().sorted().toList();
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
