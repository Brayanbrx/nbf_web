package bo.saludplena.users;

import bo.saludplena.audit.AuditService;
import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.security.PasswordHasher;
import bo.saludplena.security.PrincipalType;
import bo.saludplena.security.RateLimiter;
import bo.saludplena.shared.web.ApiException;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Inicio de sesión del personal, perfil propio y cambio de contraseña. */
@Service
class AdminAuthService {

    record AuthenticatedUser(UUID id, int authVersion) {
    }

    record Profile(UUID id, String username, String fullName, String email, String roleName,
            boolean protectedRole, boolean mustChangePassword, List<String> permissions) {
    }

    private final UserRepository users;
    private final RolePolicy policy;
    private final PasswordHasher passwords;
    private final RateLimiter limiter;
    private final AuditService audit;

    AdminAuthService(UserRepository users, RolePolicy policy, PasswordHasher passwords, RateLimiter limiter,
            AuditService audit) {
        this.users = users;
        this.policy = policy;
        this.passwords = passwords;
        this.limiter = limiter;
        this.audit = audit;
    }

    /** El mismo error para usuario inexistente, desactivado o contraseña incorrecta. */
    @Transactional(noRollbackFor = ApiException.class)
    public AuthenticatedUser login(String login, String password, String clientIp) {
        String normalized = login.strip().toLowerCase(Locale.ROOT);
        String account = "admin:" + normalized;
        limiter.hit("login-ip", clientIp);
        limiter.hit("login-account", account);

        Optional<User> found = users.findByLogin(normalized);
        if (found.isEmpty()) {
            passwords.simulateCheck(password);
            throw invalidCredentials();
        }
        User user = found.get();
        boolean matches = passwords.matches(password, user.passwordHash());
        if (!matches || !user.canAccess() || user.temporaryPasswordExpired()) {
            audit.recordAs(PrincipalType.ADMIN, user.id(), user.username(),
                    "auth.login_failed", "user", user.id(), Map.of());
            throw invalidCredentials();
        }
        limiter.reset("login-account", account);
        users.recordLogin(user.id(), Instant.now());
        audit.recordAs(PrincipalType.ADMIN, user.id(), user.username(), "auth.login", "user", user.id(), Map.of());
        return new AuthenticatedUser(user.id(), user.authVersion());
    }

    @Transactional(readOnly = true)
    public Profile profile(UUID userId) {
        User user = users.findWithRole(userId).orElseThrow(ApiException::notFound);
        List<String> permissions = user.mustChangePassword()
                ? List.of()
                : policy.effectivePermissions(user.role()).stream().sorted().toList();
        return new Profile(user.id(), user.username(), user.fullName(), user.email(), user.role().name(),
                user.role().isProtected(), user.mustChangePassword(), permissions);
    }

    /** Cambia la contraseña propia; las demás sesiones quedan revocadas. */
    @Transactional
    public AuthenticatedUser changePassword(String currentPassword, String newPassword) {
        User user = policy.operator();
        requirePassword(user, currentPassword, "currentPassword");
        if (currentPassword.equals(newPassword)) {
            throw ApiException.invalidField("newPassword", "Elige una contraseña distinta de la actual.");
        }
        user.changePassword(passwords.hash(newPassword));
        audit.record("auth.password_changed", "user", user.id(), Map.of());
        return new AuthenticatedUser(user.id(), user.authVersion());
    }

    /** Reautenticación para operaciones sensibles, con el mismo límite de intentos que el login. */
    void requireReauthentication(User operator, String password) {
        if (password == null || password.isBlank()) {
            throw ApiException.forbidden("REAUTHENTICATION_REQUIRED", "Confirma tu contraseña para continuar.");
        }
        requirePassword(operator, password, "currentPassword");
    }

    private void requirePassword(User user, String password, String field) {
        String subject = "reauth:" + CurrentPrincipal.requireId(PrincipalType.ADMIN);
        limiter.hit("login-account", subject);
        if (!passwords.matches(password, user.passwordHash())) {
            throw ApiException.invalidField(field, "La contraseña actual no es correcta.");
        }
        limiter.reset("login-account", subject);
    }

    private static ApiException invalidCredentials() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS",
                "Usuario o contraseña incorrectos.");
    }
}
