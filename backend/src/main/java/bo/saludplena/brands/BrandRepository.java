package bo.saludplena.brands;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.NativeQuery;
import org.springframework.data.jpa.repository.Query;

interface BrandRepository extends JpaRepository<Brand, UUID> {

    @Query("select b from Brand b order by b.sortOrder, b.name")
    List<Brand> findAllSorted();

    @Query("select b from Brand b where b.status = bo.saludplena.brands.BrandStatus.PUBLISHED order by b.sortOrder, b.name")
    List<Brand> findPublished();

    @Query("select b from Brand b where b.slug = :slug and b.status = bo.saludplena.brands.BrandStatus.PUBLISHED")
    Optional<Brand> findPublishedBySlug(String slug);

    @Query("select b from Brand b where b.id = :id and b.status = bo.saludplena.brands.BrandStatus.PUBLISHED")
    Optional<Brand> findPublishedById(UUID id);

    @Query("select count(b) > 0 from Brand b where b.slug = :slug and b.id <> :excludedId")
    boolean existsBySlug(String slug, UUID excludedId);

    @Query("select count(b) > 0 from Brand b where lower(b.name) = lower(:name) and b.id <> :excludedId")
    boolean existsByName(String name, UUID excludedId);

    @Query("select coalesce(max(b.sortOrder), 0) + 1 from Brand b")
    int nextSortOrder();

    @NativeQuery("SELECT exchange_rate FROM brands WHERE id = :id FOR SHARE")
    BigDecimal lockExchangeRate(UUID id);

    /** Sin tocar la versión: ordenar la lista no es editar la marca. */
    @Modifying
    @Query("update Brand b set b.sortOrder = :position where b.id = :id")
    void move(UUID id, int position);
}
