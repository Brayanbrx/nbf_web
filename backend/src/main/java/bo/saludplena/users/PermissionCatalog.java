package bo.saludplena.users;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/** Catálogo de permisos en memoria: solo cambia con una migración, es decir, con un reinicio. */
@Component
class PermissionCatalog {

    private final PermissionRepository repository;
    private volatile List<Permission> all;

    PermissionCatalog(PermissionRepository repository) {
        this.repository = repository;
    }

    List<Permission> all() {
        List<Permission> current = all;
        if (current == null) {
            current = List.copyOf(repository.findCatalog());
            all = current;
        }
        return current;
    }

    Set<String> codes() {
        return all().stream().map(Permission::code).collect(Collectors.toCollection(LinkedHashSet::new));
    }
}
