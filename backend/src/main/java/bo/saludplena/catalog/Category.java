package bo.saludplena.catalog;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;

/** Categoría compartida entre marcas, con hasta tres niveles. */
@Entity
@Table(name = "categories")
class Category {

    @Id
    private UUID id;
    private String name;
    private String slug;
    @Column(name = "parent_id")
    private UUID parentId;
    @Column(name = "sort_order")
    private int sortOrder;
    private boolean active;
    @Version
    private Integer version;
    @Column(name = "created_at", updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at")
    private Instant updatedAt;

    protected Category() {
    }

    Category(String name, String slug, UUID parentId, int sortOrder) {
        this.id = UUID.randomUUID();
        this.name = name;
        this.slug = slug;
        this.parentId = parentId;
        this.sortOrder = sortOrder;
        this.active = true;
        this.createdAt = Instant.now();
        this.updatedAt = createdAt;
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    void edit(String newName, String newSlug, UUID newParentId, int newSortOrder, boolean newActive) {
        this.name = newName;
        this.slug = newSlug;
        this.parentId = newParentId;
        this.sortOrder = newSortOrder;
        this.active = newActive;
    }

    UUID id() {
        return id;
    }

    String name() {
        return name;
    }

    String slug() {
        return slug;
    }

    UUID parentId() {
        return parentId;
    }

    int sortOrder() {
        return sortOrder;
    }

    boolean active() {
        return active;
    }

    int version() {
        return version;
    }
}
