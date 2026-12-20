package bo.saludplena.customers;

import bo.saludplena.audit.AuditService;
import bo.saludplena.customers.CustomerTokenRepository.Purpose;
import bo.saludplena.security.PasswordHasher;
import bo.saludplena.security.PrincipalType;
import bo.saludplena.security.RateLimiter;
import bo.saludplena.shared.web.ApiException;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Registro, verificación, acceso y recuperación de clientes. Registro, reenvío y recuperación responden
 * siempre igual: no revelan si un correo tiene cuenta.
 */
@Service
class CustomerAuthService {

    record AuthenticatedCustomer(UUID id, int authVersion) {
    }

    private final CustomerRepository customers;
    private final CustomerTokenService tokens;
    private final CustomerEmails emails;
    private final PasswordHasher passwords;
    private final RateLimiter limiter;
    private final AuditService audit;

    CustomerAuthService(CustomerRepository customers, CustomerTokenService tokens, CustomerEmails emails,
            PasswordHasher passwords, RateLimiter limiter, AuditService audit) {
        this.customers = customers;
        this.tokens = tokens;
        this.emails = emails;
        this.passwords = passwords;
        this.limiter = limiter;
        this.audit = audit;
    }

    @Transactional
    public void register(String name, String email, String password, String clientIp) {
        String normalized = normalize(email);
        limitEmailRequest(normalized, clientIp);
        // El hash se calcula siempre, exista o no la cuenta, para no revelarlo por el tiempo de respuesta.
        String passwordHash = passwords.hash(password);
        Optional<Customer> existing = customers.findByEmail(normalized);
        if (existing.isEmpty()) {
            Customer customer = customers.saveAndFlush(new Customer(name.strip(), normalized, passwordHash));
            audit("customer.registered", customer.id());
            sendVerification(customer);
            return;
        }
        Customer customer = existing.get();
        switch (customer.status()) {
            case PENDING_VERIFICATION -> {
                customer.replacePendingRegistration(name.strip(), passwordHash);
                sendVerification(customer);
            }
            case ACTIVE -> emails.accountExists(customer);
            case DISABLED -> { /* Sin respuesta distinta ni correo. */ }
        }
    }

    @Transactional
    public void verifyEmail(String token, String clientIp) {
        limiter.hit("token-ip", clientIp);
        Customer customer = consume(Purpose.VERIFY_EMAIL, token);
        customer.verifyEmail();
        audit("customer.email_verified", customer.id());
    }

    @Transactional
    public void resendVerification(String email, String clientIp) {
        String normalized = normalize(email);
        limitEmailRequest(normalized, clientIp);
        customers.findByEmail(normalized)
                .filter(customer -> customer.status() == CustomerStatus.PENDING_VERIFICATION)
                .ifPresent(this::sendVerification);
    }

    /** Solo distingue "correo sin verificar" o "cuenta desactivada" a quien ya probó la contraseña. */
    @Transactional(noRollbackFor = ApiException.class)
    public AuthenticatedCustomer login(String email, String password, String clientIp) {
        String normalized = normalize(email);
        String account = "customer:" + normalized;
        limiter.hit("login-ip", clientIp);
        limiter.hit("login-account", account);

        Optional<Customer> found = customers.findByEmail(normalized);
        if (found.isEmpty()) {
            passwords.simulateCheck(password);
            throw invalidCredentials();
        }
        Customer customer = found.get();
        if (!passwords.matches(password, customer.passwordHash())) {
            throw invalidCredentials();
        }
        limiter.reset("login-account", account);
        return switch (customer.status()) {
            case ACTIVE -> new AuthenticatedCustomer(customer.id(), customer.authVersion());
            case PENDING_VERIFICATION -> throw ApiException.forbidden("EMAIL_NOT_VERIFIED",
                    "Confirma tu correo para iniciar sesión.");
            case DISABLED -> throw ApiException.forbidden("ACCOUNT_DISABLED",
                    "Tu cuenta está desactivada. Escríbenos para ayudarte.");
        };
    }

    @Transactional
    public void forgotPassword(String email, String clientIp) {
        String normalized = normalize(email);
        limitEmailRequest(normalized, clientIp);
        customers.findByEmail(normalized).ifPresent(customer -> {
            switch (customer.status()) {
                case ACTIVE -> emails.passwordReset(customer, tokens.issue(customer.id(), Purpose.RESET_PASSWORD));
                case PENDING_VERIFICATION -> sendVerification(customer);
                case DISABLED -> { /* Sin respuesta distinta ni correo. */ }
            }
        });
    }

    /** No inicia sesión: el cliente entra después con la contraseña nueva. */
    @Transactional
    public void resetPassword(String token, String newPassword, String clientIp) {
        limiter.hit("token-ip", clientIp);
        Customer customer = consume(Purpose.RESET_PASSWORD, token);
        if (customer.status() != CustomerStatus.ACTIVE) {
            throw invalidToken();
        }
        customer.changePassword(passwords.hash(newPassword));
        tokens.invalidateAll(customer.id(), Purpose.RESET_PASSWORD);
        limiter.reset("login-account", "customer:" + customer.email());
        emails.passwordChanged(customer);
        audit("customer.password_reset", customer.id());
    }

    private Customer consume(Purpose purpose, String token) {
        return tokens.consume(purpose, token)
                .flatMap(customers::findById)
                .orElseThrow(CustomerAuthService::invalidToken);
    }

    private void sendVerification(Customer customer) {
        emails.verification(customer, tokens.issue(customer.id(), Purpose.VERIFY_EMAIL));
    }

    private void limitEmailRequest(String email, String clientIp) {
        limiter.hit("email-request-ip", clientIp);
        limiter.hit("email-request-account", email);
    }

    private void audit(String action, UUID customerId) {
        audit.recordAs(PrincipalType.CUSTOMER, customerId, null, action, "customer", customerId, Map.of());
    }

    private static String normalize(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    private static ApiException invalidCredentials() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Correo o contraseña incorrectos.");
    }

    private static ApiException invalidToken() {
        return new ApiException(HttpStatus.BAD_REQUEST, "TOKEN_INVALID",
                "El enlace no es válido, ya se usó o venció.");
    }
}
