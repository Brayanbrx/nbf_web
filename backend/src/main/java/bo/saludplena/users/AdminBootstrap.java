package bo.saludplena.users;

import bo.saludplena.audit.AuditService;
import bo.saludplena.security.PasswordHasher;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Crea el primer administrador si la tabla de usuarios está vacía. La contraseña llega en el Docker
 * secret {@code bootstrap_admin_password} y hay que cambiarla al entrar; después ya no se usa.
 */
@Component
class AdminBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);
    private static final int MIN_PASSWORD_LENGTH = 12;

    private final UserRepository users;
    private final RoleRepository roles;
    private final PasswordHasher passwords;
    private final AuditService audit;
    private final String username;
    private final String email;
    private final String password;

    AdminBootstrap(UserRepository users, RoleRepository roles, PasswordHasher passwords, AuditService audit,
            @Value("${saludplena.bootstrap.admin-username}") String username,
            @Value("${saludplena.bootstrap.admin-email}") String email,
            @Value("${bootstrap_admin_password:}") String password) {
        this.users = users;
        this.roles = roles;
        this.passwords = passwords;
        this.audit = audit;
        this.username = username;
        this.email = email;
        this.password = password.strip();
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Role administrators = roles.lockProtected();
        if (users.count() > 0) {
            return;
        }
        if (password.length() < MIN_PASSWORD_LENGTH) {
            log.warn("No hay usuarios del panel y falta el secreto bootstrap_admin_password (mínimo {} caracteres)",
                    MIN_PASSWORD_LENGTH);
            return;
        }
        User admin = new User(username, email, "Administrador inicial", administrators);
        admin.setTemporaryPassword(passwords.hash(password), null);
        users.saveAndFlush(admin);
        audit.recordSystem("user.bootstrapped", "user", admin.id(), Map.of("username", username));
        log.info("Administrador inicial '{}' creado; debe cambiar su contraseña al entrar", username);
    }
}
