package bo.saludplena.customers;

import bo.saludplena.audit.AuditService;
import bo.saludplena.customers.CustomerTokenRepository.Purpose;
import bo.saludplena.security.PasswordHasher;
import bo.saludplena.shared.web.ApiException;
import bo.saludplena.shared.web.PageResponse;
import bo.saludplena.users.Reauthentication;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class CustomerAdminService {

    /** Dominio reservado: nunca recibe correo. Distingue las cuentas cuyos datos se borraron. */
    private static final String ERASED_DOMAIN = "@cuenta-eliminada.invalid";

    record CustomerRow(UUID id, String name, String email, CustomerStatus status) {
    }

    record CustomerDetail(UUID id, String name, String email, CustomerStatus status, Instant createdAt, int version,
            boolean erased) {
        static CustomerDetail of(Customer customer) {
            return new CustomerDetail(customer.id(), customer.name(), customer.email(), customer.status(),
                    customer.createdAt(), customer.version(), customer.email().endsWith(ERASED_DOMAIN));
        }
    }

    private final CustomerRepository customers;
    private final CustomerTokenService tokens;
    private final AuditService audit;
    private final Reauthentication reauthentication;
    private final PasswordHasher passwords;
    private final ApplicationEventPublisher events;
    private final JdbcClient jdbc;
    private final EntityManager entities;

    CustomerAdminService(CustomerRepository customers, CustomerTokenService tokens, AuditService audit,
            Reauthentication reauthentication, PasswordHasher passwords, ApplicationEventPublisher events,
            JdbcClient jdbc, EntityManager entities) {
        this.reauthentication = reauthentication;
        this.passwords = passwords;
        this.events = events;
        this.jdbc = jdbc;
        this.entities = entities;
        this.customers = customers;
        this.tokens = tokens;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public PageResponse<CustomerRow> search(String query, CustomerStatus status, int page, int size) {
        Page<Customer> found = customers.search(query.strip().toLowerCase(Locale.ROOT), status,
                PageRequest.of(PageResponse.clampPage(page), PageResponse.clampSize(size)));
        return new PageResponse<>(found.map(c -> new CustomerRow(c.id(), c.name(), c.email(), c.status())).getContent(),
                found.getNumber(), found.getSize(), found.getTotalElements());
    }

    @Transactional(readOnly = true)
    public CustomerDetail detail(UUID id) {
        return CustomerDetail.of(customers.findById(id).orElseThrow(ApiException::notFound));
    }

    @Transactional
    public CustomerDetail setEnabled(UUID id, boolean enabled, int version) {
        Customer customer = customers.lockById(id).orElseThrow(ApiException::notFound);
        if (customer.version() != version) {
            throw ApiException.staleVersion();
        }
        if (customer.email().endsWith(ERASED_DOMAIN)) {
            throw ApiException.conflict("CUSTOMER_ERASED", "Los datos de esta cuenta ya se borraron.");
        }
        CustomerStatus before = customer.status();
        boolean wasEnabled = before != CustomerStatus.DISABLED;
        if (enabled != wasEnabled) {
            customer.setEnabled(enabled);
            if (!enabled) {
                tokens.invalidateAll(id, Purpose.VERIFY_EMAIL);
                tokens.invalidateAll(id, Purpose.RESET_PASSWORD);
            }
            customers.flush();
            audit.record(enabled ? "customer.enabled" : "customer.disabled", "customer", id,
                    Map.of("status", Map.of("before", before.name(), "after", customer.status().name())));
        }
        return CustomerDetail.of(customer);
    }

    /**
     * Baja definitiva a pedido de la persona. La fila queda sin datos para que sus pedidos sigan cuadrando; el
     * correo queda libre para registrarse otra vez. Solo un administrador del sistema, con su contraseña.
     */
    @Transactional
    public CustomerDetail erase(UUID id, String password, int version) {
        reauthentication.requireSystemAdministrator(password);
        Customer customer = customers.lockById(id).orElseThrow(ApiException::notFound);
        if (customer.version() != version) {
            throw ApiException.staleVersion();
        }
        if (customer.status() != CustomerStatus.DISABLED) {
            throw ApiException.conflict("CUSTOMER_NOT_DISABLED", "Desactiva la cuenta antes de borrar sus datos.");
        }
        events.publishEvent(new CustomerErased(id));
        for (String table : new String[] {"customer_addresses", "customer_action_tokens", "notification_outbox"}) {
            jdbc.sql("DELETE FROM " + table + " WHERE customer_id = ?").param(id).update();
        }
        jdbc.sql("""
                UPDATE customers SET name = 'Cuenta eliminada', email = ?, phone = NULL, password_hash = ?,
                    auth_version = auth_version + 1, version = version + 1, updated_at = now() WHERE id = ?
                """).params(id + ERASED_DOMAIN, passwords.hash(UUID.randomUUID().toString()), id).update();
        audit.record("customer.erased", "customer", id, Map.of());
        entities.refresh(customer);
        return CustomerDetail.of(customer);
    }
}
