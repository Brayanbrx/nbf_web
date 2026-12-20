package bo.saludplena.users;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

/** Rol del panel. El rol protegido recibe todo el catálogo y no se puede editar ni eliminar. */
@Entity
@Table(name = "roles")
class Role {

    @Id
    private UUID id;
    private String name;
    private String description;
    @Column(name = "protected", updatable = false)
    private boolean protectedRole;
    private boolean enabled;
    @Version
    private Integer version;
    @Column(name = "created_at", updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at")
    private Instant updatedAt;

    @ElementCollection
    @CollectionTable(name = "role_permissions", joinColumns = @JoinColumn(name = "role_id"))
    @Column(name = "permission_code")
    private Set<String> permissions = new HashSet<>();

    protected Role() {
    }

    Role(String name, String description, Set<String> permissions) {
        this.id = UUID.randomUUID();
        this.name = name;
        this.description = description;
        this.enabled = true;
        this.createdAt = Instant.now();
        this.updatedAt = createdAt;
        this.permissions.addAll(permissions);
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    void edit(String newName, String newDescription, boolean newEnabled) {
        this.name = newName;
        this.description = newDescription;
        this.enabled = newEnabled;
    }

    void replacePermissions(Set<String> codes) {
        permissions.retainAll(codes);
        permissions.addAll(codes);
        touch();
    }

    UUID id() {
        return id;
    }

    String name() {
        return name;
    }

    String description() {
        return description;
    }

    boolean isProtected() {
        return protectedRole;
    }

    boolean enabled() {
        return enabled;
    }

    int version() {
        return version;
    }

    /** Permisos asignados. Para los efectivos, incluido el rol protegido, usar {@link RolePolicy}. */
    Set<String> assignedPermissions() {
        return Set.copyOf(permissions);
    }
}
