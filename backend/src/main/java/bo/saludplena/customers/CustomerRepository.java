package bo.saludplena.customers;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface CustomerRepository extends JpaRepository<Customer, UUID> {

    Optional<Customer> findByEmail(String email);

    @Query("""
            select c from Customer c where (:status is null or c.status = :status)
            and (:q = '' or locate(:q, lower(c.name)) > 0 or locate(:q, c.email) > 0)
            order by c.createdAt desc, c.id
            """)
    Page<Customer> search(String q, CustomerStatus status, Pageable pageable);

    /** Serializa los cambios de direcciones de un mismo cliente. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Customer c where c.id = :id")
    Optional<Customer> lockById(UUID id);
}
