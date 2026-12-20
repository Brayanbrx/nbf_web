package bo.saludplena.brands;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Lo que otros módulos necesitan saber de las marcas, sin acceder a sus tablas. */
@Service
public class BrandDirectory {

    public record BrandInfo(UUID id, String name, String slug, BrandStatus status, PriceCurrency priceCurrency,
            BigDecimal exchangeRate) {

        static BrandInfo of(Brand b) {
            return new BrandInfo(b.id(), b.name(), b.slug(), b.status(), b.priceCurrency(), b.exchangeRate());
        }

        public boolean published() {
            return status == BrandStatus.PUBLISHED;
        }
    }

    private final BrandRepository brands;

    BrandDirectory(BrandRepository brands) {
        this.brands = brands;
    }

    /** Todas las marcas, en su orden de aparición. Son pocas decenas. */
    @Transactional(readOnly = true)
    public List<BrandInfo> all() {
        return brands.findAllSorted().stream().map(BrandInfo::of).toList();
    }

    @Transactional(readOnly = true)
    public List<BrandInfo> published() {
        return brands.findPublished().stream().map(BrandInfo::of).toList();
    }

    @Transactional(readOnly = true)
    public Optional<BrandInfo> find(UUID id) {
        return brands.findById(id).map(BrandInfo::of);
    }

    /**
     * Tipo de cambio vigente, que no podrá cambiar hasta que termine la transacción actual. Sin este bloqueo,
     * un precio guardado a la vez que cambia el tipo de cambio quedaría calculado con el anterior.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public BigDecimal lockExchangeRate(UUID id) {
        return brands.lockExchangeRate(id);
    }
}
