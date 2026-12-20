package bo.saludplena.users;

import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.security.PrincipalType;
import bo.saludplena.shared.web.ApiException;
import java.util.Collection;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Reglas contra el escalamiento de privilegios: nadie concede, quita ni administra permisos que no
 * posee, y solo un administrador del sistema gestiona a otro.
 */
@Component
class RolePolicy {

    private final PermissionCatalog catalog;
    private final UserRepository users;

    RolePolicy(PermissionCatalog catalog, UserRepository users) {
        this.catalog = catalog;
        this.users = users;
    }

    Set<String> effectivePermissions(Role role) {
        return role.isProtected() ? catalog.codes() : role.assignedPermissions();
    }

    User operator() {
        return users.findWithRole(CurrentPrincipal.requireId(PrincipalType.ADMIN)).orElseThrow(ApiException::notFound);
    }

    /** El operador puede gestionar el rol (o a quien lo tenga) solo si cubre todos sus permisos. */
    void requireCanManage(Role role) {
        if (role.isProtected() && !operator().role().isProtected()) {
            throw ApiException.forbidden("PROTECTED_ROLE",
                    "Solo un administrador del sistema puede gestionar ese acceso.");
        }
        requireOwned(effectivePermissions(role));
    }

    void requireOwned(Collection<String> permissions) {
        if (!CurrentPrincipal.permissions().containsAll(permissions)) {
            throw ApiException.forbidden("PERMISSION_ESCALATION",
                    "No puedes gestionar permisos que tú no tienes.");
        }
    }

    void requireNotSelf(UUID targetUserId) {
        if (CurrentPrincipal.requireId(PrincipalType.ADMIN).equals(targetUserId)) {
            throw ApiException.conflict("SELF_CHANGE_NOT_ALLOWED",
                    "No puedes hacer este cambio sobre tu propio usuario.");
        }
    }
}
