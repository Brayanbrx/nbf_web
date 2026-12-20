package bo.saludplena.orders;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/** Única fila de reglas de los pedidos. Cambiarla afecta a lo que ocurra después, no a los plazos ya fijados. */
@Entity
@Table(name = "order_settings")
class OrderSettings {

    static final short ID = 1;

    /**
     * @param requestHours solicitud sin confirmar
     * @param quoteHours   cotización sin aceptar
     * @param paymentHours tiempo para pagar después de aceptar
     * @param accessDays   vigencia del enlace privado
     * @param cashEnabled  el cliente puede pagar en efectivo
     * @param cashNote     condiciones del efectivo que lee el cliente; puede ser {@code null}
     */
    @Embeddable
    record Values(
            @Column(name = "request_hours") int requestHours,
            @Column(name = "quote_hours") int quoteHours,
            @Column(name = "payment_hours") int paymentHours,
            @Column(name = "access_days") int accessDays,
            @Column(name = "max_quantity") int maxQuantity,
            @Column(name = "max_products") int maxProducts,
            @Column(name = "name_required") boolean nameRequired,
            @Column(name = "phone_required") boolean phoneRequired,
            @Column(name = "cash_enabled") boolean cashEnabled,
            @Column(name = "cash_note") String cashNote) {
    }

    @Id
    private Short id;
    @Embedded
    private Values values;
    @Column(name = "qr_asset_id")
    private UUID qrAssetId;
    @Version
    private Integer version;
    @Column(name = "updated_at")
    private Instant updatedAt;

    protected OrderSettings() {
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    void edit(Values newValues) {
        values = newValues;
    }

    void changeQr(UUID assetId) {
        qrAssetId = assetId;
    }

    Values values() {
        return values;
    }

    UUID qrAssetId() {
        return qrAssetId;
    }

    int version() {
        return version;
    }

    Instant requestDeadline() {
        return in(Duration.ofHours(values.requestHours()));
    }

    Instant quoteDeadline() {
        return in(Duration.ofHours(values.quoteHours()));
    }

    Instant paymentDeadline() {
        return in(Duration.ofHours(values.paymentHours()));
    }

    Instant accessDeadline() {
        return in(Duration.ofDays(values.accessDays()));
    }

    private static Instant in(Duration duration) {
        return Instant.now().plus(duration);
    }
}
