package bo.saludplena.catalog;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Listados de productos para el panel y la tienda: una consulta por página, con su foto principal. Todos los
 * valores van como parámetros; el texto SQL solo combina fragmentos fijos.
 */
@Repository
class ProductSearchRepository {

    /** Palabra buscada, con las marcas y categorías cuyo nombre la contiene. */
    record Word(String text, Set<UUID> brandIds, Set<UUID> categoryIds) {
    }

    /** {@code null} en un filtro significa «cualquiera»; vacío, «ninguno». AND entre filtros y OR dentro. */
    record Filter(List<Word> words, Set<UUID> brandIds, Set<UUID> categoryIds, Set<UUID> goalIds,
            Set<Presentation> presentations, Set<Availability> availabilities, BigDecimal minPrice,
            BigDecimal maxPrice, PublicationStatus status) {

        boolean matchesNothing() {
            return isEmpty(brandIds) || isEmpty(categoryIds) || isEmpty(goalIds);
        }

        private static boolean isEmpty(Collection<?> values) {
            return values != null && values.isEmpty();
        }
    }

    enum Sort {
        /** Con texto buscado, primero lo que coincide en el nombre; después, lo más nuevo. */
        RELEVANCE("p.first_published_at DESC NULLS LAST, p.id"),
        NEWEST("p.first_published_at DESC NULLS LAST, p.id"),
        PRICE_ASC("p.price, p.id"),
        PRICE_DESC("p.price DESC, p.id"),
        NAME("search_normalize(p.name), p.id");

        private final String sql;

        Sort(String sql) {
            this.sql = sql;
        }
    }

    record Row(UUID id, UUID brandId, UUID categoryId, String name, String slug, String sku,
            PublicationStatus status, Availability availability, Presentation presentation, String netContent,
            BigDecimal basePrice, BigDecimal price, UUID imageId, String imageAlt) {
    }

    private static final String SELECT = """
            SELECT p.id, p.brand_id, p.category_id, p.name, p.slug, p.sku, p.publication_status, p.availability,
                   p.presentation, p.net_content, p.base_price, p.price, i.asset_id, i.alt_text
            FROM products p LEFT JOIN product_images i ON i.product_id = p.id AND i.sort_order = 0
            """;

    private final JdbcClient jdbc;

    ProductSearchRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<Row> find(Filter filter, Sort sort, int page, int size) {
        if (filter.matchesNothing()) {
            return List.of();
        }
        Map<String, Object> params = new HashMap<>();
        String where = where(filter, params);
        StringBuilder order = new StringBuilder();
        if (sort == Sort.RELEVANCE) {
            for (int i = 0; i < filter.words().size(); i++) {
                order.append(i == 0 ? "(" : " + ")
                        .append("(search_normalize(p.name) LIKE search_normalize(:word").append(i).append("))::int");
            }
            order.append(order.isEmpty() ? "" : ") DESC, ");
        }
        params.put("size", size);
        params.put("offset", (long) page * size);
        return jdbc.sql(SELECT + where + " ORDER BY " + order + sort.sql + " LIMIT :size OFFSET :offset")
                .params(params).query(ProductSearchRepository::row).list();
    }

    long count(Filter filter) {
        if (filter.matchesNothing()) {
            return 0;
        }
        Map<String, Object> params = new HashMap<>();
        String where = where(filter, params);
        return jdbc.sql("SELECT count(*) FROM products p" + where).params(params).query(Long.class).single();
    }

    /** Publicados de la misma categoría o con objetivos en común; primero los que más coinciden. */
    List<Row> related(Product product, Set<UUID> publishedBrandIds, int limit) {
        Set<UUID> goals = product.goalIds().isEmpty() ? Set.of(new UUID(0, 0)) : product.goalIds();
        return jdbc.sql(SELECT + """
                CROSS JOIN LATERAL (
                    SELECT count(*) AS shared FROM product_wellness_goals g
                    WHERE g.product_id = p.id AND g.wellness_goal_id IN (:goals)
                ) goals
                WHERE p.publication_status = 'PUBLISHED' AND p.brand_id IN (:brands) AND p.id <> :id
                  AND (p.category_id = :category OR goals.shared > 0)
                ORDER BY (p.category_id = :category)::int + goals.shared DESC, p.first_published_at DESC, p.id
                LIMIT :limit
                """)
                .param("goals", goals).param("brands", publishedBrandIds).param("id", product.id())
                .param("category", product.categoryId()).param("limit", limit)
                .query(ProductSearchRepository::row).list();
    }

    Map<String, UUID> idsBySlug(Collection<String> slugs) {
        Map<String, UUID> ids = new HashMap<>();
        if (!slugs.isEmpty()) {
            jdbc.sql("SELECT slug, id FROM products WHERE slug IN (:slugs)").param("slugs", slugs)
                    .query((rs, row) -> ids.put(rs.getString("slug"), rs.getObject("id", UUID.class))).list();
        }
        return ids;
    }

    long countPublished(Collection<UUID> publishedBrandIds) {
        return publishedBrandIds.isEmpty() ? 0 : jdbc.sql("""
                SELECT count(*) FROM products
                WHERE publication_status = 'PUBLISHED' AND brand_id IN (:brands)
                """).param("brands", publishedBrandIds).query(Long.class).single();
    }

    List<Row> byIds(Collection<UUID> ids) {
        return ids.isEmpty() ? List.of() : jdbc.sql(SELECT + " WHERE p.id IN (:ids)").param("ids", ids)
                .query(ProductSearchRepository::row).list();
    }

    /** De estos productos, los que se ven en la tienda. Sin un orden determinado. */
    List<Row> published(Collection<UUID> ids, Collection<UUID> publishedBrandIds) {
        return ids.isEmpty() || publishedBrandIds.isEmpty() ? List.of() : jdbc.sql(SELECT + """
                WHERE p.publication_status = 'PUBLISHED' AND p.id IN (:ids) AND p.brand_id IN (:brands)
                """)
                .param("ids", ids).param("brands", publishedBrandIds).query(ProductSearchRepository::row).list();
    }

    /** Destacados de una marca en su orden. */
    List<Row> featured(UUID brandId, boolean onlyPublished) {
        return jdbc.sql(SELECT + """
                JOIN brand_featured_products f ON f.product_id = p.id AND f.brand_id = :brand
                WHERE (NOT :onlyPublished OR p.publication_status = 'PUBLISHED')
                ORDER BY f.sort_order
                """)
                .param("brand", brandId).param("onlyPublished", onlyPublished)
                .query(ProductSearchRepository::row).list();
    }

    /** Destacados publicados de varias marcas: primero el principal de cada una, luego el segundo… */
    List<Row> featured(Set<UUID> brandIds, int limit) {
        return brandIds.isEmpty() ? List.of() : jdbc.sql(SELECT + """
                JOIN brand_featured_products f ON f.product_id = p.id
                WHERE p.publication_status = 'PUBLISHED' AND f.brand_id IN (:brands)
                ORDER BY f.sort_order, p.first_published_at DESC, p.id
                LIMIT :limit
                """)
                .param("brands", brandIds).param("limit", limit).query(ProductSearchRepository::row).list();
    }

    void replaceFeatured(UUID brandId, List<UUID> productIds) {
        jdbc.sql("DELETE FROM brand_featured_products WHERE brand_id = ?").param(brandId).update();
        for (int i = 0; i < productIds.size(); i++) {
            jdbc.sql("INSERT INTO brand_featured_products (brand_id, product_id, sort_order) VALUES (?, ?, ?)")
                    .params(brandId, productIds.get(i), i).update();
        }
    }

    private static String where(Filter f, Map<String, Object> params) {
        List<String> conditions = new ArrayList<>();
        conditions.add("TRUE");
        for (int i = 0; i < f.words().size(); i++) {
            Word word = f.words().get(i);
            List<String> options = new ArrayList<>();
            options.add("p.search_text LIKE search_normalize(:word" + i + ")");
            params.put("word" + i, "%" + escape(word.text()) + "%");
            if (!word.brandIds().isEmpty()) {
                options.add("p.brand_id IN (:wordBrands" + i + ")");
                params.put("wordBrands" + i, word.brandIds());
            }
            if (!word.categoryIds().isEmpty()) {
                options.add("p.category_id IN (:wordCategories" + i + ")");
                params.put("wordCategories" + i, word.categoryIds());
            }
            conditions.add("(" + String.join(" OR ", options) + ")");
        }
        if (f.status() != null) {
            conditions.add("p.publication_status = :status");
            params.put("status", f.status().name());
        }
        if (f.brandIds() != null) {
            conditions.add("p.brand_id IN (:brands)");
            params.put("brands", f.brandIds());
        }
        if (f.categoryIds() != null) {
            conditions.add("p.category_id IN (:categories)");
            params.put("categories", f.categoryIds());
        }
        if (f.goalIds() != null) {
            conditions.add("""
                    EXISTS (SELECT 1 FROM product_wellness_goals g
                            WHERE g.product_id = p.id AND g.wellness_goal_id IN (:goals))""");
            params.put("goals", f.goalIds());
        }
        if (f.presentations() != null && !f.presentations().isEmpty()) {
            conditions.add("p.presentation IN (:presentations)");
            params.put("presentations", f.presentations().stream().map(Enum::name).toList());
        }
        if (f.availabilities() != null && !f.availabilities().isEmpty()) {
            conditions.add("p.availability IN (:availabilities)");
            params.put("availabilities", f.availabilities().stream().map(Enum::name).toList());
        }
        if (f.minPrice() != null) {
            conditions.add("p.price >= :minPrice");
            params.put("minPrice", f.minPrice());
        }
        if (f.maxPrice() != null) {
            conditions.add("p.price <= :maxPrice");
            params.put("maxPrice", f.maxPrice());
        }
        return " WHERE " + String.join(" AND ", conditions);
    }

    /** Los comodines que escriba la persona se buscan como texto. */
    private static String escape(String text) {
        return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private static Row row(ResultSet rs, int index) throws SQLException {
        return new Row(rs.getObject("id", UUID.class), rs.getObject("brand_id", UUID.class),
                rs.getObject("category_id", UUID.class), rs.getString("name"), rs.getString("slug"),
                rs.getString("sku"), PublicationStatus.valueOf(rs.getString("publication_status")),
                Availability.valueOf(rs.getString("availability")),
                Presentation.valueOf(rs.getString("presentation")), rs.getString("net_content"),
                rs.getBigDecimal("base_price"), rs.getBigDecimal("price"), rs.getObject("asset_id", UUID.class),
                rs.getString("alt_text"));
    }
}
