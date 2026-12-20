package bo.saludplena.orders;

import bo.saludplena.audit.AuditService;
import bo.saludplena.content.OrderRules;
import bo.saludplena.media.MediaPurpose;
import bo.saludplena.media.MediaService;
import bo.saludplena.shared.web.ApiException;
import bo.saludplena.users.Reauthentication;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Plazos, límites y formas de pago. */
@Service
class OrderSettingsService implements OrderRules {

    /** @param ordersWithOldQr referencias por pagar cuya cotización lleva un QR anterior */
    record View(OrderSettings.Values values, UUID qrImageId, List<String> ordersWithOldQr, int version) {
    }

    private final OrderSettingsRepository repository;
    private final QuoteRepository quotes;
    private final MediaService media;
    private final Reauthentication reauthentication;
    private final AuditService audit;

    OrderSettingsService(OrderSettingsRepository repository, QuoteRepository quotes, MediaService media,
            Reauthentication reauthentication, AuditService audit) {
        this.repository = repository;
        this.quotes = quotes;
        this.media = media;
        this.reauthentication = reauthentication;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public OrderSettings current() {
        return repository.findById(OrderSettings.ID).orElseThrow();
    }

    @Override
    @Transactional(readOnly = true)
    public Rules rules() {
        OrderSettings.Values v = current().values();
        return new Rules(v.maxQuantity(), v.maxProducts(), v.nameRequired(), v.phoneRequired(), v.cashEnabled(),
                v.cashNote());
    }

    @Transactional(readOnly = true)
    public View view() {
        return view(current());
    }

    @Transactional
    public View update(OrderSettings.Values values, int version) {
        OrderSettings settings = editable(version);
        Map<String, Object> changes = changes(settings.values(), values);
        settings.edit(values);
        repository.flush();
        audit.record("settings.orders_updated", "settings", "orders", changes);
        return view(settings);
    }

    /** Las cotizaciones ya enviadas conservan el QR con el que se hicieron. */
    @Transactional
    public View changeQr(UUID imageId, String currentPassword, int version) {
        reauthentication.require(currentPassword);
        media.requirePurpose(imageId, MediaPurpose.QR, "imageId");
        OrderSettings settings = editable(version);
        Map<String, Object> changes = new LinkedHashMap<>();
        put(changes, "qr", settings.qrAssetId(), imageId);
        settings.changeQr(imageId);
        repository.flush();
        audit.record("settings.qr_updated", "settings", "orders", changes);
        return view(settings);
    }

    @Transactional(readOnly = true)
    public MediaService.Original qr() {
        UUID id = current().qrAssetId();
        if (id == null) {
            throw ApiException.notFound();
        }
        return media.original(id, MediaPurpose.QR);
    }

    private OrderSettings editable(int version) {
        OrderSettings settings = current();
        if (settings.version() != version) {
            throw ApiException.staleVersion();
        }
        return settings;
    }

    private View view(OrderSettings settings) {
        UUID qr = settings.qrAssetId();
        return new View(settings.values(), qr, qr == null ? List.of() : quotes.unpaidWithOtherQr(qr),
                settings.version());
    }

    private static Map<String, Object> changes(OrderSettings.Values before, OrderSettings.Values after) {
        Map<String, Object> changes = new LinkedHashMap<>();
        put(changes, "requestHours", before.requestHours(), after.requestHours());
        put(changes, "quoteHours", before.quoteHours(), after.quoteHours());
        put(changes, "paymentHours", before.paymentHours(), after.paymentHours());
        put(changes, "accessDays", before.accessDays(), after.accessDays());
        put(changes, "maxQuantity", before.maxQuantity(), after.maxQuantity());
        put(changes, "maxProducts", before.maxProducts(), after.maxProducts());
        put(changes, "nameRequired", before.nameRequired(), after.nameRequired());
        put(changes, "phoneRequired", before.phoneRequired(), after.phoneRequired());
        put(changes, "cashEnabled", before.cashEnabled(), after.cashEnabled());
        put(changes, "cashNote", before.cashNote(), after.cashNote());
        return changes;
    }

    private static void put(Map<String, Object> changes, String field, Object before, Object after) {
        if (!Objects.equals(after, before)) {
            changes.put(field, Map.of("before", before == null ? "" : before, "after", after == null ? "" : after));
        }
    }
}
