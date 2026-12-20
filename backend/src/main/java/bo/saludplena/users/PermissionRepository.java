package bo.saludplena.users;

import java.util.List;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface PermissionRepository extends Repository<Permission, String> {

    @Query("select p from Permission p order by p.sortOrder")
    List<Permission> findCatalog();
}
