package bo.saludplena.content;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface ContentPageRepository extends JpaRepository<ContentPage, String> {

    @Query("select p from ContentPage p order by p.sortOrder")
    List<ContentPage> findAllSorted();
}
