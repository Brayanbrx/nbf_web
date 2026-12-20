package bo.saludplena.content;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;

/** Página legal. Su dirección es fija; el título, el texto y si se publica, editables. */
@Entity
@Table(name = "content_pages")
class ContentPage {

    @Id
    private String slug;
    private String title;
    private String body;
    private boolean published;
    @Column(name = "sort_order")
    private int sortOrder;
    @Version
    private Integer version;
    @Column(name = "updated_at")
    private Instant updatedAt;

    protected ContentPage() {
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    void edit(String newTitle, String newBody, boolean nowPublished) {
        title = newTitle;
        body = newBody;
        published = nowPublished;
    }

    String slug() {
        return slug;
    }

    String title() {
        return title;
    }

    String body() {
        return body;
    }

    boolean published() {
        return published;
    }

    int version() {
        return version;
    }

    Instant updatedAt() {
        return updatedAt;
    }
}
