package bo.saludplena.bundles;

import bo.saludplena.catalog.PublicationStatus;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface BundleRepository extends JpaRepository<Bundle, UUID> {

    @Query("select b from Bundle b where b.status = :status order by b.firstPublishedAt desc, b.id")
    List<Bundle> findByStatus(PublicationStatus status);

    @Query("select b from Bundle b where b.slug in :slugs")
    List<Bundle> findBySlugs(Collection<String> slugs);

    @Query("select count(b) > 0 from Bundle b where b.slug = :slug and b.id <> :excludedId")
    boolean existsBySlug(String slug, UUID excludedId);

    @Query("select count(b) > 0 from Bundle b where b.sku = :sku and b.id <> :excludedId")
    boolean existsBySku(String sku, UUID excludedId);
}
