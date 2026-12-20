package bo.saludplena.orders;

import bo.saludplena.shared.web.ApiException;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "orders")
class Order {

    record Contact(String city, String name, String phone, String note) {
    }

    /** Copia de una dirección guardada en la cuenta. */
    @Embeddable
    record Delivery(
            @Column(name = "delivery_recipient", updatable = false) String recipient,
            @Column(name = "delivery_address", updatable = false) String address,
            @Column(name = "delivery_reference", updatable = false) String reference,
            @Column(name = "delivery_phone", updatable = false) String phone) {
    }

    @Id
    private UUID id;
    @Column(updatable = false)
    private String reference;
    @Column(name = "customer_id", updatable = false)
    private UUID customerId;
    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "access_token_hash")
    private String accessTokenHash;
    @Column(name = "access_expires_at")
    private Instant accessExpiresAt;
    @Enumerated(EnumType.STRING)
    private OrderStatus status;
    @Column(name = "expires_at")
    private Instant expiresAt;
    @Column(updatable = false)
    private String city;
    @Column(name = "contact_name", updatable = false)
    private String contactName;
    @Column(name = "contact_phone", updatable = false)
    private String contactPhone;
    @Column(updatable = false)
    private String note;
    @Embedded
    private Delivery delivery;
    private BigDecimal subtotal;
    @Column(name = "shipping_amount")
    private BigDecimal shippingAmount;
    private BigDecimal total;
    @ElementCollection
    @CollectionTable(name = "order_items", joinColumns = @JoinColumn(name = "order_id"))
    @OrderColumn(name = "position")
    private List<OrderItem> items = new ArrayList<>();
    @Version
    private Integer version;
    @Column(name = "created_at", updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at")
    private Instant updatedAt;

    protected Order() {
    }

    /** @param customerId {@code null} si se compra como invitado */
    Order(UUID id, String reference, UUID customerId, String accessTokenHash, Instant accessExpiresAt,
            Instant expiresAt, Contact contact, Delivery delivery, List<OrderItem> items) {
        this.id = id;
        this.reference = reference;
        this.customerId = customerId;
        this.accessTokenHash = accessTokenHash;
        this.accessExpiresAt = accessExpiresAt;
        this.status = OrderStatus.PENDING_CONFIRMATION;
        this.expiresAt = expiresAt;
        this.city = contact.city();
        this.contactName = contact.name();
        this.contactPhone = contact.phone();
        this.note = contact.note();
        this.delivery = delivery;
        this.items.addAll(items);
        this.subtotal = items.stream().map(OrderItem::lineTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        this.createdAt = Instant.now();
        this.updatedAt = createdAt;
    }

    /** Otra cotización del vendedor. Las cantidades del pedido original no cambian: van en la cotización. */
    void propose(BigDecimal newSubtotal, BigDecimal shipping, Instant acceptBy) {
        moveTo(OrderStatus.PENDING_ACCEPTANCE);
        subtotal = newSubtotal;
        shippingAmount = shipping;
        total = newSubtotal.add(shipping);
        expiresAt = acceptBy;
    }

    void accept(Instant payBy) {
        moveTo(OrderStatus.CONFIRMED);
        expiresAt = payBy;
    }

    /** Único lugar donde cambia el estado. Fuera de las etapas con plazo, no queda ninguno. */
    void moveTo(OrderStatus next) {
        if (!status.canBecome(next)) {
            throw invalidStep();
        }
        status = next;
        expiresAt = null;
        updatedAt = Instant.now();
    }

    static ApiException invalidStep() {
        return ApiException.conflict("INVALID_TRANSITION",
                "El pedido está en otra etapa y ya no admite esta operación. Recarga para ver cómo quedó.");
    }

    void changeLink(String tokenHash, Instant validUntil) {
        accessTokenHash = tokenHash;
        accessExpiresAt = validUntil;
        updatedAt = Instant.now();
    }

    /** Solo se prorroga un enlace vigente. Si venció o se revocó, hace falta emitir otro. */
    void keepLinkUntil(Instant validUntil) {
        if (hasLink() && accessExpiresAt.isAfter(Instant.now()) && validUntil.isAfter(accessExpiresAt)) {
            accessExpiresAt = validUntil;
        }
    }

    boolean hasLink() {
        return accessTokenHash != null;
    }

    UUID customerId() {
        return customerId;
    }

    int version() {
        return version;
    }

    UUID id() {
        return id;
    }

    String reference() {
        return reference;
    }

    OrderStatus status() {
        return status;
    }

    Instant accessExpiresAt() {
        return accessExpiresAt;
    }

    Instant expiresAt() {
        return expiresAt;
    }

    Contact contact() {
        return new Contact(city, contactName, contactPhone, note);
    }

    Delivery delivery() {
        return delivery;
    }

    BigDecimal subtotal() {
        return subtotal;
    }

    BigDecimal shippingAmount() {
        return shippingAmount;
    }

    BigDecimal total() {
        return total;
    }

    List<OrderItem> items() {
        return List.copyOf(items);
    }

    Instant createdAt() {
        return createdAt;
    }
}
