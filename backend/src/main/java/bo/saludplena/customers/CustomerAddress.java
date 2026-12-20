package bo.saludplena.customers;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "customer_addresses")
class CustomerAddress {

    record Data(String label, String recipient, String city, String addressLine, String reference, String phone) {
    }

    @Id
    private UUID id;
    @Column(name = "customer_id", updatable = false)
    private UUID customerId;
    private String label;
    private String recipient;
    private String city;
    @Column(name = "address_line")
    private String addressLine;
    private String reference;
    private String phone;
    @Column(name = "is_default")
    private boolean defaultAddress;
    @Version
    private Integer version;
    @Column(name = "created_at", updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at")
    private Instant updatedAt;

    protected CustomerAddress() {
    }

    CustomerAddress(UUID customerId, Data data, boolean defaultAddress) {
        this.id = UUID.randomUUID();
        this.customerId = customerId;
        this.createdAt = Instant.now();
        this.updatedAt = createdAt;
        edit(data, defaultAddress);
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    final void edit(Data data, boolean makeDefault) {
        label = data.label();
        recipient = data.recipient();
        city = data.city();
        addressLine = data.addressLine();
        reference = data.reference();
        phone = data.phone();
        defaultAddress = makeDefault;
    }

    UUID id() {
        return id;
    }

    Data data() {
        return new Data(label, recipient, city, addressLine, reference, phone);
    }

    boolean isDefault() {
        return defaultAddress;
    }
}
