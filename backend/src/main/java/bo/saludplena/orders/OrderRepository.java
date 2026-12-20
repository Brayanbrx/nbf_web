package bo.saludplena.orders;

import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface OrderRepository extends JpaRepository<Order, UUID> {

    record Summary(UUID id, String reference, OrderStatus status, Instant createdAt, int products,
            BigDecimal subtotal, BigDecimal total) {
    }

    boolean existsByReference(String reference);

    /** Un enlace vencido o revocado se comporta como inexistente. */
    @Query("select o from Order o left join fetch o.items where o.accessTokenHash = :hash and o.accessExpiresAt > :now")
    Optional<Order> findByAccess(String hash, Instant now);

    @Query("select o from Order o left join fetch o.items where o.id = :id and o.customerId = :customerId")
    Optional<Order> findOwned(UUID id, UUID customerId);

    /** Sin las líneas: PostgreSQL no bloquea el lado opcional de un LEFT JOIN. Se cargan al usarlas. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from Order o where o.id = :id")
    Optional<Order> lockById(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from Order o where o.accessTokenHash = :hash and o.accessExpiresAt > :now")
    Optional<Order> lockByAccess(String hash, Instant now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from Order o where o.id = :id and o.customerId = :customerId")
    Optional<Order> lockOwned(UUID id, UUID customerId);

    @Query(value = """
            select new bo.saludplena.orders.OrderRepository$Summary(
                o.id, o.reference, o.status, o.createdAt, size(o.items), o.subtotal, o.total)
            from Order o where o.customerId = :customerId order by o.createdAt desc, o.id
            """, countQuery = "select count(o) from Order o where o.customerId = :customerId")
    Page<Summary> findOwned(UUID customerId, Pageable page);
}
