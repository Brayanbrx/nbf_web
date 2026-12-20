package bo.saludplena.catalog;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface ProductRepository extends JpaRepository<Product, UUID> {

    @Query("select p.slug from Product p where p.brandId in :brands and p.status = bo.saludplena.catalog.PublicationStatus.PUBLISHED order by p.slug")
    java.util.List<String> publishedSlugs(java.util.List<UUID> brands);

    @Query("select p from Product p where p.slug = :slug and p.status = bo.saludplena.catalog.PublicationStatus.PUBLISHED")
    Optional<Product> findPublishedBySlug(String slug);

    @Query("select p from Product p where p.id = :id and p.status = bo.saludplena.catalog.PublicationStatus.PUBLISHED")
    Optional<Product> findPublishedById(UUID id);

    @Query("select count(p) > 0 from Product p where p.slug = :slug and p.id <> :excludedId")
    boolean existsBySlug(String slug, UUID excludedId);

    @Query("select count(p) > 0 from Product p where p.brandId = :brandId and p.sku = :sku and p.id <> :excludedId")
    boolean existsBySku(UUID brandId, String sku, UUID excludedId);

    @Query("""
            select count(p) from Product p
            where p.categoryId = :categoryId and p.status <> bo.saludplena.catalog.PublicationStatus.ARCHIVED""")
    long countActiveByCategory(UUID categoryId);
}
