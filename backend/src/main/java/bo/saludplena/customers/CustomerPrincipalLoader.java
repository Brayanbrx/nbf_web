package bo.saludplena.customers;

import bo.saludplena.security.PrincipalState;
import bo.saludplena.security.PrincipalStateLoader;
import bo.saludplena.security.PrincipalType;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Solo una cuenta activa (correo verificado) mantiene sesión; nunca aporta permisos del panel. */
@Component
class CustomerPrincipalLoader implements PrincipalStateLoader {

    private final CustomerRepository customers;

    CustomerPrincipalLoader(CustomerRepository customers) {
        this.customers = customers;
    }

    @Override
    public PrincipalType type() {
        return PrincipalType.CUSTOMER;
    }

    @Override
    public Optional<PrincipalState> load(UUID id) {
        return customers.findById(id)
                .filter(customer -> customer.status() == CustomerStatus.ACTIVE)
                .map(customer -> new PrincipalState(customer.authVersion(), false, null, Set.of()));
    }
}
