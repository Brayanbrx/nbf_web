package bo.saludplena.content;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;

/** Única fila de ajustes del sitio. Lo que está vacío no se muestra en la tienda. */
@Entity
@Table(name = "site_settings")
class SiteSettings {

    static final short ID = 1;

    @Embeddable
    record Values(
            @Column(name = "site_name") String siteName,
            String whatsapp,
            String email,
            String city,
            String address,
            @Column(name = "opening_hours") String openingHours,
            String about,
            @Column(name = "facebook_url") String facebookUrl,
            @Column(name = "instagram_url") String instagramUrl,
            @Column(name = "tiktok_url") String tiktokUrl) {
    }

    @Id
    private Short id;
    @Embedded
    private Values values;
    @Version
    private Integer version;
    @Column(name = "updated_at")
    private Instant updatedAt;

    protected SiteSettings() {
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    void edit(Values newValues) {
        values = newValues;
    }

    Values values() {
        return values;
    }

    int version() {
        return version;
    }
}
