package bo.saludplena.users;

import bo.saludplena.security.PrincipalState;
import bo.saludplena.security.PrincipalStateLoader;
import bo.saludplena.security.PrincipalType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Estado vigente del personal: usuario activo, rol activo y permisos actuales del rol. */
@Component
class AdminPrincipalLoader implements PrincipalStateLoader {

    private final UserRepository users;
    private final RolePolicy policy;

    AdminPrincipalLoader(UserRepository users, RolePolicy policy) {
        this.users = users;
        this.policy = policy;
    }

    @Override
    public PrincipalType type() {
        return PrincipalType.ADMIN;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<PrincipalState> load(UUID id) {
        return users.findWithRole(id)
                .filter(User::canAccess)
                .map(user -> new PrincipalState(user.authVersion(), user.mustChangePassword(), user.username(),
                        policy.effectivePermissions(user.role())));
    }
}
