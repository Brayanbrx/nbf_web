package bo.saludplena.content;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Única fila con los textos de la portada y de «Cómo comprar». Texto plano: la tienda lo pinta sin HTML. */
@Entity
@Table(name = "store_texts")
class StoreTexts {

    static final short ID = 1;

    /** Un paso de la compra o una pregunta con su respuesta. */
    record Item(String title, String text) {
    }

    @Embeddable
    record Values(
            @Column(name = "hero_title") String heroTitle,
            @Column(name = "hero_text") String heroText,
            @Column(name = "buy_intro") String buyIntro,
            @JdbcTypeCode(SqlTypes.JSON) List<Item> steps,
            @JdbcTypeCode(SqlTypes.JSON) List<Item> questions) {
    }

    @Id
    private Short id;
    @Embedded
    private Values values;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "home_theme")
    private HomeTheme theme;
    @ElementCollection
    @CollectionTable(name = "home_sections", joinColumns = @JoinColumn(name = "texts_id"))
    @OrderColumn(name = "sort_order")
    private List<HomeSection> sections = new ArrayList<>();
    @Version
    private Integer version;
    @Column(name = "updated_at")
    private Instant updatedAt;

    protected StoreTexts() {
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

    HomeTheme theme() {
        return theme;
    }

    List<HomeSection> sections() {
        return List.copyOf(sections);
    }

    void layout(HomeTheme theme, List<HomeSection> layout) {
        this.theme = theme;
        sections.clear();
        sections.addAll(layout);
        touch();
    }

    int version() {
        return version;
    }
}
