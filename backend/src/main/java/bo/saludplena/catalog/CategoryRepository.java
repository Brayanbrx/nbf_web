package bo.saludplena.catalog;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.NativeQuery;
import org.springframework.data.jpa.repository.Query;

interface CategoryRepository extends JpaRepository<Category, UUID> {

    @Query("select c from Category c order by c.sortOrder, c.name")
    List<Category> findAllSorted();

    /** Los cambios del árbol van de uno en uno: dos movimientos a la vez podrían formar un ciclo. */
    @NativeQuery("SELECT 1 FROM pg_advisory_xact_lock(hashtext('categories.tree'))")
    Integer lockTree();

    /** Asignar productos puede hacerse a la vez, pero no mientras cambia el árbol. */
    @NativeQuery("SELECT 1 FROM pg_advisory_xact_lock_shared(hashtext('categories.tree'))")
    Integer lockTreeShared();

    @Modifying
    @Query("update Category c set c.sortOrder = :position where c.id = :id")
    void move(UUID id, int position);
}
