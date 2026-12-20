package bo.saludplena.customers;

import bo.saludplena.audit.AuditService;
import bo.saludplena.customers.CustomerAuthService.AuthenticatedCustomer;
import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.security.PasswordHasher;
import bo.saludplena.security.PrincipalType;
import bo.saludplena.security.RateLimiter;
import bo.saludplena.shared.web.ApiException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Datos propios del cliente. El ID sale siempre de la sesión. */
@Service
class CustomerAccountService {

    static final int MAX_ADDRESSES = 20;
    private static final UUID NONE = new UUID(0, 0);

    record Profile(String name, String email, String phone) {
    }

    record AddressView(UUID id, String label, String recipient, String city, String addressLine, String reference,
            String phone, boolean isDefault) {

        static AddressView of(CustomerAddress address) {
            CustomerAddress.Data data = address.data();
            return new AddressView(address.id(), data.label(), data.recipient(), data.city(), data.addressLine(),
                    data.reference(), data.phone(), address.isDefault());
        }
    }

    private final CustomerRepository customers;
    private final CustomerAddressRepository addresses;
    private final CustomerEmails emails;
    private final PasswordHasher passwords;
    private final RateLimiter limiter;
    private final AuditService audit;

    CustomerAccountService(CustomerRepository customers, CustomerAddressRepository addresses, CustomerEmails emails,
            PasswordHasher passwords, RateLimiter limiter, AuditService audit) {
        this.customers = customers;
        this.addresses = addresses;
        this.emails = emails;
        this.passwords = passwords;
        this.limiter = limiter;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public Profile profile() {
        return profile(current());
    }

    @Transactional
    public Profile updateProfile(String name, String phone) {
        Customer customer = current();
        customer.editProfile(name.strip(), blankToNull(phone));
        return profile(customer);
    }

    @Transactional
    public AuthenticatedCustomer changePassword(String currentPassword, String newPassword) {
        Customer customer = current();
        String subject = "reauth:customer:" + customer.id();
        limiter.hit("login-account", subject);
        if (!passwords.matches(currentPassword, customer.passwordHash())) {
            throw ApiException.invalidField("currentPassword", "La contraseña actual no es correcta.");
        }
        limiter.reset("login-account", subject);
        if (currentPassword.equals(newPassword)) {
            throw ApiException.invalidField("newPassword", "Elige una contraseña distinta de la actual.");
        }
        customer.changePassword(passwords.hash(newPassword));
        emails.passwordChanged(customer);
        audit.record("customer.password_changed", "customer", customer.id(), Map.of());
        return new AuthenticatedCustomer(customer.id(), customer.authVersion());
    }

    @Transactional(readOnly = true)
    public List<AddressView> addresses() {
        return addresses.findOwned(currentId()).stream().map(AddressView::of).toList();
    }

    /** La primera dirección queda como predeterminada. */
    @Transactional
    public AddressView addAddress(CustomerAddress.Data data, boolean makeDefault) {
        UUID customerId = lockCurrent();
        long count = addresses.countByCustomerId(customerId);
        if (count >= MAX_ADDRESSES) {
            throw ApiException.conflict("ADDRESS_LIMIT", "Puedes guardar hasta " + MAX_ADDRESSES + " direcciones.");
        }
        boolean isDefault = makeDefault || count == 0;
        if (isDefault) {
            addresses.clearDefault(customerId, NONE);
        }
        return AddressView.of(addresses.save(new CustomerAddress(customerId, data, isDefault)));
    }

    @Transactional
    public AddressView updateAddress(UUID id, CustomerAddress.Data data, boolean makeDefault) {
        UUID customerId = lockCurrent();
        requireOwned(id, customerId);
        if (makeDefault) {
            addresses.clearDefault(customerId, id);
        }
        CustomerAddress address = requireOwned(id, customerId);
        address.edit(data, makeDefault);
        return AddressView.of(address);
    }

    @Transactional
    public void deleteAddress(UUID id) {
        UUID customerId = lockCurrent();
        addresses.delete(requireOwned(id, customerId));
    }

    private CustomerAddress requireOwned(UUID id, UUID customerId) {
        return addresses.findByIdAndCustomerId(id, customerId).orElseThrow(ApiException::notFound);
    }

    private UUID lockCurrent() {
        return customers.lockById(currentId()).orElseThrow(ApiException::notFound).id();
    }

    private Customer current() {
        return customers.findById(currentId()).orElseThrow(ApiException::notFound);
    }

    private static UUID currentId() {
        return CurrentPrincipal.requireId(PrincipalType.CUSTOMER);
    }

    private static Profile profile(Customer customer) {
        return new Profile(customer.name(), customer.email(), customer.phone());
    }

    static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
