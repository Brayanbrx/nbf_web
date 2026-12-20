package bo.saludplena.customers;

import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Lo que otros módulos necesitan de una cuenta, sin acceder a sus tablas. */
@Service
public class CustomerDirectory {

    public record SavedAddress(String recipient, String city, String addressLine, String reference, String phone) {
    }

    private final CustomerAddressRepository addresses;
    private final CustomerRepository customers;

    CustomerDirectory(CustomerAddressRepository addresses, CustomerRepository customers) {
        this.addresses = addresses;
        this.customers = customers;
    }

    @Transactional(readOnly = true)
    public boolean exists(UUID customerId) {
        return customers.existsById(customerId);
    }

    /** Vacío si no existe o si es de otra persona. */
    @Transactional(readOnly = true)
    public Optional<SavedAddress> findAddress(UUID customerId, UUID addressId) {
        return addresses.findByIdAndCustomerId(addressId, customerId).map(CustomerAddress::data)
                .map(d -> new SavedAddress(d.recipient(), d.city(), d.addressLine(), d.reference(), d.phone()));
    }
}
