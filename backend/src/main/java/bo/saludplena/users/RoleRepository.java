package bo.saludplena.users;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface RoleRepository extends JpaRepository<Role, UUID> {

    @Query("select r from Role r order by r.protectedRole desc, lower(r.name)")
    List<Role> findAllSorted();

    @Query("select count(r) > 0 from Role r where lower(r.name) = lower(:name) and r.id <> :excludedId")
    boolean existsByName(String name, UUID excludedId);

    /** Serializa los cambios que pueden dejar al sistema sin administradores. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Role r where r.protectedRole = true")
    Role lockProtected();
}
