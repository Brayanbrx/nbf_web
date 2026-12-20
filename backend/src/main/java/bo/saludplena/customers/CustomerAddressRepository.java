package bo.saludplena.customers;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

/** Todas las consultas filtran por cliente: un ID ajeno se comporta como inexistente. */
interface CustomerAddressRepository extends JpaRepository<CustomerAddress, UUID> {

    @Query("select a from CustomerAddress a where a.customerId = :customerId order by a.defaultAddress desc, a.createdAt")
    List<CustomerAddress> findOwned(UUID customerId);

    Optional<CustomerAddress> findByIdAndCustomerId(UUID id, UUID customerId);

    long countByCustomerId(UUID customerId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update versioned CustomerAddress a set a.defaultAddress = false
            where a.customerId = :customerId and a.defaultAddress = true and a.id <> :keepId
            """)
    void clearDefault(UUID customerId, UUID keepId);
}
