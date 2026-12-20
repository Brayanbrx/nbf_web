package bo.saludplena.users;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface UserRepository extends JpaRepository<User, UUID> {

    @Query("select u from User u join fetch u.role where u.id = :id")
    Optional<User> findWithRole(UUID id);

    /** Sin tocar la versión: entrar no es editar, y dos accesos simultáneos no deben chocar. */
    @Modifying
    @Query("update User u set u.lastLoginAt = :at where u.id = :id")
    void recordLogin(UUID id, Instant at);

    @Query("select u from User u join fetch u.role where u.username = :login or u.email = :login")
    Optional<User> findByLogin(String login);

    @EntityGraph(attributePaths = "role")
    @Query("""
            select u from User u
            where :q = '' or u.username like concat('%', :q, '%') escape '!'
               or u.email like concat('%', :q, '%') escape '!'
               or lower(u.fullName) like concat('%', :q, '%') escape '!'
            """)
    Page<User> search(String q, Pageable pageable);

    boolean existsByUsername(String username);

    @Query("select count(u) > 0 from User u where u.email = :email and u.id <> :excludedId")
    boolean existsByEmail(String email, UUID excludedId);

    @Query("select count(u) from User u where u.role.id = :roleId")
    long countByRole(UUID roleId);

    @Query("select u.role.id as roleId, count(u) as total from User u group by u.role.id")
    List<RoleCount> countPerRole();

    @Query("""
            select count(u) from User u
            where u.role.protectedRole = true and u.enabled = true and u.id <> :excludedId
            """)
    long countOtherActiveAdministrators(UUID excludedId);

    interface RoleCount {
        UUID getRoleId();

        long getTotal();
    }
}
