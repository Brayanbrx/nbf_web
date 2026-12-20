package bo.saludplena.users;

import bo.saludplena.audit.AuditService;
import bo.saludplena.security.PasswordHasher;
import bo.saludplena.security.SecureTokens;
import bo.saludplena.shared.web.ApiException;
import bo.saludplena.shared.web.PageResponse;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Gestión de usuarios del panel. Las contraseñas temporales se muestran una sola vez y no se registran. */
@Service
class UserAdminService {

    private static final UUID NONE = new UUID(0, 0);

    record UserView(UUID id, String username, String email, String fullName, UUID roleId, String roleName,
            boolean protectedRole, boolean enabled, boolean mustChangePassword, Instant lastLoginAt, int version) {

        static UserView of(User user) {
            return new UserView(user.id(), user.username(), user.email(), user.fullName(), user.role().id(),
                    user.role().name(), user.role().isProtected(), user.enabled(), user.mustChangePassword(),
                    user.lastLoginAt(), user.version());
        }
    }

    record UserWithPassword(UserView user, String temporaryPassword) {
    }

    private final UserRepository users;
    private final RoleRepository roles;
    private final RolePolicy policy;
    private final AdminAuthService auth;
    private final PasswordHasher passwords;
    private final AuditService audit;

    UserAdminService(UserRepository users, RoleRepository roles, RolePolicy policy, AdminAuthService auth,
            PasswordHasher passwords, AuditService audit) {
        this.users = users;
        this.roles = roles;
        this.policy = policy;
        this.auth = auth;
        this.passwords = passwords;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public PageResponse<UserView> search(String query, int page, int size) {
        int safePage = PageResponse.clampPage(page);
        int safeSize = PageResponse.clampSize(size);
        String pattern = query == null ? "" : query.strip().toLowerCase(Locale.ROOT)
                .replace("!", "!!").replace("%", "!%").replace("_", "!_");
        Page<User> result = users.search(pattern,
                PageRequest.of(safePage, safeSize, Sort.by("username")));
        return new PageResponse<>(result.map(UserView::of).getContent(), safePage, safeSize,
                result.getTotalElements());
    }

    @Transactional(readOnly = true)
    public UserView get(UUID id) {
        return UserView.of(find(id));
    }

    @Transactional
    public UserWithPassword create(String username, String email, String fullName, UUID roleId,
            String currentPassword) {
        String normalizedUsername = username.strip().toLowerCase(Locale.ROOT);
        String normalizedEmail = normalizeEmail(email);
        Role role = assignableRole(roleId, currentPassword);
        if (users.existsByUsername(normalizedUsername)) {
            throw ApiException.conflict("USERNAME_TAKEN", "Ese nombre de usuario ya existe.");
        }
        requireEmailFree(normalizedEmail, NONE);

        User user = new User(normalizedUsername, normalizedEmail, fullName.strip(), role);
        String temporaryPassword = issueTemporaryPassword(user);
        users.saveAndFlush(user);
        audit.record("user.created", "user", user.id(),
                Map.of("username", user.username(), "role", role.name()));
        return new UserWithPassword(UserView.of(user), temporaryPassword);
    }

    @Transactional
    public UserView update(UUID id, String fullName, String email, int version) {
        User user = findManageable(id, version);
        String normalizedEmail = normalizeEmail(email);
        requireEmailFree(normalizedEmail, id);
        Map<String, Object> changes = new LinkedHashMap<>();
        change(changes, "fullName", user.fullName(), fullName.strip());
        change(changes, "email", user.email(), normalizedEmail);
        user.edit(fullName.strip(), normalizedEmail);
        users.flush();
        audit.record("user.updated", "user", id, changes);
        return UserView.of(user);
    }

    /** Surte efecto en la siguiente petición del usuario: los permisos se leen de la base. */
    @Transactional
    public UserView assignRole(UUID id, UUID roleId, int version, String currentPassword) {
        policy.requireNotSelf(id);
        User user = findManageable(id, version);
        Role role = assignableRole(roleId, currentPassword);
        Role previous = user.role();
        if (previous.isProtected() && !role.isProtected()) {
            requireAnotherAdministrator(id);
        }
        user.assignRole(role);
        users.flush();
        audit.record("user.role_assigned", "user", id, Map.of("role", change(previous.name(), role.name())));
        return UserView.of(user);
    }

    @Transactional
    public UserView setEnabled(UUID id, boolean enabled, int version) {
        policy.requireNotSelf(id);
        User user = findManageable(id, version);
        if (!enabled && user.role().isProtected()) {
            requireAnotherAdministrator(id);
        }
        if (user.enabled() != enabled) {
            user.setEnabled(enabled);
            users.flush();
            audit.record(enabled ? "user.enabled" : "user.disabled", "user", id, Map.of());
        }
        return UserView.of(user);
    }

    @Transactional
    public UserWithPassword resetPassword(UUID id) {
        policy.requireNotSelf(id);
        User user = find(id);
        policy.requireCanManage(user.role());
        String temporaryPassword = issueTemporaryPassword(user);
        users.flush();
        audit.record("user.password_reset", "user", id, Map.of());
        return new UserWithPassword(UserView.of(user), temporaryPassword);
    }

    @Transactional
    public void revokeSessions(UUID id) {
        policy.requireNotSelf(id);
        User user = find(id);
        policy.requireCanManage(user.role());
        user.revokeSessions();
        audit.record("user.sessions_revoked", "user", id, Map.of());
    }

    private String issueTemporaryPassword(User user) {
        String temporaryPassword = SecureTokens.newTemporaryPassword();
        user.setTemporaryPassword(passwords.hash(temporaryPassword),
                Instant.now().plus(User.TEMPORARY_PASSWORD_TTL));
        return temporaryPassword;
    }

    /** Conceder el rol de administrador del sistema exige además confirmar la contraseña propia. */
    private Role assignableRole(UUID roleId, String currentPassword) {
        Role role = roles.findById(roleId)
                .orElseThrow(() -> ApiException.invalidField("roleId", "El rol elegido no existe."));
        if (!role.enabled()) {
            throw ApiException.invalidField("roleId", "El rol elegido está desactivado.");
        }
        policy.requireCanManage(role);
        if (role.isProtected()) {
            auth.requireReauthentication(policy.operator(), currentPassword);
        }
        return role;
    }

    /** El bloqueo del rol protegido evita que dos peticiones simultáneas quiten a los dos últimos. */
    private void requireAnotherAdministrator(UUID excludedId) {
        roles.lockProtected();
        if (users.countOtherActiveAdministrators(excludedId) == 0) {
            throw ApiException.conflict("LAST_ADMINISTRATOR",
                    "Debe quedar al menos un administrador del sistema activo.");
        }
    }

    private User findManageable(UUID id, int version) {
        User user = find(id);
        policy.requireCanManage(user.role());
        if (user.version() != version) {
            throw ApiException.staleVersion();
        }
        return user;
    }

    private User find(UUID id) {
        return users.findWithRole(id).orElseThrow(ApiException::notFound);
    }

    private void requireEmailFree(String email, UUID excludedId) {
        if (users.existsByEmail(email, excludedId)) {
            throw ApiException.conflict("EMAIL_TAKEN", "Ese correo ya pertenece a otro usuario del panel.");
        }
    }

    private static String normalizeEmail(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    private static void change(Map<String, Object> changes, String field, String before, String after) {
        if (!before.equals(after)) {
            changes.put(field, change(before, after));
        }
    }

    private static Map<String, String> change(String before, String after) {
        return Map.of("before", before, "after", after);
    }
}
