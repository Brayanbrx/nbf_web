package bo.saludplena.catalog;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;

/** Objetivo de bienestar («energía», «descanso»): otra forma de encontrar productos. */
@Entity
@Table(name = "wellness_goals")
class WellnessGoal {

    /** La tienda y el panel dibujan cada ícono; no se suben archivos. */
    enum Icon {
        GENERAL,
        ENERGY,
        DIGESTION,
        SLEEP,
        SKIN,
        IMMUNITY,
        JOINTS,
        HEART,
        MIND,
        WEIGHT
    }

    @Id
    private UUID id;
    private String name;
    private String slug;
    @Enumerated(EnumType.STRING)
    private Icon icon;
    @Column(name = "sort_order")
    private int sortOrder;
    private boolean active;
    @Version
    private Integer version;
    @Column(name = "created_at", updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at")
    private Instant updatedAt;

    protected WellnessGoal() {
    }

    WellnessGoal(String name, String slug, Icon icon, int sortOrder) {
        this.id = UUID.randomUUID();
        this.name = name;
        this.slug = slug;
        this.icon = icon;
        this.sortOrder = sortOrder;
        this.active = true;
        this.createdAt = Instant.now();
        this.updatedAt = createdAt;
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    void edit(String newName, String newSlug, Icon newIcon, boolean newActive) {
        this.name = newName;
        this.slug = newSlug;
        this.icon = newIcon;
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

    Icon icon() {
        return icon;
    }

    boolean active() {
        return active;
    }

    int version() {
        return version;
    }
}
