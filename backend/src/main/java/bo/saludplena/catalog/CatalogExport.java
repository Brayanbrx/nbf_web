package bo.saludplena.catalog;

import bo.saludplena.brands.BrandDirectory;
import bo.saludplena.brands.BrandDirectory.BrandInfo;
import java.math.BigDecimal;
import java.util.Set;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Lectura por cursor. El catálogo y las marcas pertenecen a la misma instantánea de PostgreSQL. */
@Service
public class CatalogExport {
    public record Entry(String brand, String sku, String name, String category, String currency,
            BigDecimal basePrice, BigDecimal price, Availability availability, Presentation presentation,
            String netContent, String goals, String description, String ingredients, String directions,
            String warnings, String allergens, boolean featured, PublicationStatus status, UUID id, int version) {
    }

    private static final String SQL = """
            SELECT p.id, p.version, p.brand_id, p.sku, p.name, p.base_price, p.price, p.availability, p.presentation,
                   p.net_content, p.description, p.ingredients, p.directions, p.warnings, p.allergens,
                   p.publication_status, f.product_id IS NOT NULL AS featured,
                   concat_ws(' > ', grandparent.name, parent.name, c.name) AS category,
                   (SELECT string_agg(g.name, '; ' ORDER BY g.sort_order, g.name)
                      FROM product_wellness_goals pg JOIN wellness_goals g ON g.id = pg.wellness_goal_id
                     WHERE pg.product_id = p.id) AS goals
              FROM products p
              LEFT JOIN categories c ON c.id = p.category_id
              LEFT JOIN categories parent ON parent.id = c.parent_id
              LEFT JOIN categories grandparent ON grandparent.id = parent.parent_id
              LEFT JOIN brand_featured_products f ON f.brand_id = p.brand_id AND f.product_id = p.id
             ORDER BY p.brand_id, p.sku
            """;

    private final JdbcTemplate jdbc;
    private final BrandDirectory directory;
    private final CategoryRepository categories;
    private final WellnessGoalRepository goals;

    CatalogExport(JdbcTemplate jdbc, BrandDirectory directory, CategoryRepository categories, WellnessGoalRepository goals) {
        this.jdbc = jdbc;
        this.directory = directory;
        this.categories = categories;
        this.goals = goals;
    }

    public record Options(Set<String> categories, Set<String> goals) {}

    @Transactional(readOnly = true)
    public Options activeOptions() {
        Set<String> paths = CatalogImport.paths(categories.findAllSorted()).entrySet().stream()
                .filter(entry -> entry.getValue().active()).map(Map.Entry::getKey).collect(Collectors.toSet());
        return new Options(paths, goals.findAllSorted().stream().filter(WellnessGoal::active)
                .map(WellnessGoal::name).collect(Collectors.toSet()));
    }

    public static boolean validCode(String code) {
        return ProductService.SKU.matcher(code).matches();
    }

    public static BigDecimal previewPrice(BigDecimal base, BigDecimal exchangeRate) {
        BigDecimal price = ProductPricing.inBolivianos(base, exchangeRate);
        return price.signum() > 0 && price.compareTo(ProductPricing.MAX_PRICE) <= 0 ? price : null;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public void forEach(Consumer<Entry> consumer) {
        Map<UUID, BrandInfo> brands = directory.all().stream()
                .collect(Collectors.toMap(BrandInfo::id, Function.identity()));
        jdbc.query(connection -> {
            var statement = connection.prepareStatement(SQL);
            statement.setFetchSize(200);
            return statement;
        }, (RowCallbackHandler) rs -> {
            BrandInfo brand = brands.get(rs.getObject("brand_id", UUID.class));
            consumer.accept(new Entry(brand.name(), rs.getString("sku"), rs.getString("name"),
                    rs.getString("category"), brand.priceCurrency().name(), rs.getBigDecimal("base_price"),
                    rs.getBigDecimal("price"), Availability.valueOf(rs.getString("availability")),
                    Presentation.valueOf(rs.getString("presentation")), rs.getString("net_content"), rs.getString("goals"),
                    rs.getString("description"), rs.getString("ingredients"), rs.getString("directions"),
                    rs.getString("warnings"), rs.getString("allergens"), rs.getBoolean("featured"),
                    PublicationStatus.valueOf(rs.getString("publication_status")),
                    rs.getObject("id", UUID.class), rs.getInt("version")));
        });
    }
}
