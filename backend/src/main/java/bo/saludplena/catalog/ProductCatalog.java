package bo.saludplena.catalog;

import bo.saludplena.brands.BrandDirectory;
import bo.saludplena.brands.BrandDirectory.BrandInfo;
import bo.saludplena.catalog.ProductSearchRepository.Filter;
import bo.saludplena.catalog.ProductSearchRepository.Sort;
import bo.saludplena.shared.slug.SlugRedirects;
import bo.saludplena.shared.web.ApiException;
import bo.saludplena.shared.web.PageResponse;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Catálogo de la tienda: solo productos publicados de marcas publicadas. */
@Service
public class ProductCatalog {

    @Transactional(readOnly = true)
    public List<String> publishedSlugs(List<UUID> visibleBrands) {
        return visibleBrands.isEmpty() ? List.of() : products.publishedSlugs(visibleBrands);
    }

    /** Filtros de la dirección compartida. Las listas vacías no filtran. */
    record Query(String text, List<String> brands, List<String> categories, List<String> goals,
            Set<Presentation> presentations, Set<Availability> availabilities, BigDecimal minPrice,
            BigDecimal maxPrice, Sort sort) {
    }

    private static final int RELATED = 4;
    private static final int FEATURED = 8;

    private final ProductRepository products;
    private final ProductSearchRepository search;
    private final SearchTerms terms;
    private final ProductViews views;
    private final CategoryRepository categories;
    private final WellnessGoalRepository goals;
    private final BrandDirectory brands;
    private final SlugRedirects redirects;

    ProductCatalog(ProductRepository products, ProductSearchRepository search, SearchTerms terms,
            ProductViews views, CategoryRepository categories, WellnessGoalRepository goals, BrandDirectory brands,
            SlugRedirects redirects) {
        this.products = products;
        this.search = search;
        this.terms = terms;
        this.views = views;
        this.categories = categories;
        this.goals = goals;
        this.brands = brands;
        this.redirects = redirects;
    }

    @Transactional(readOnly = true)
    public PageResponse<ProductViews.PublicCard> page(Query query, int page, int size) {
        int safePage = PageResponse.clampPage(page);
        int safeSize = PageResponse.clampSize(size);
        List<BrandInfo> visible = brands.published();
        List<Category> tree = categories.findAllSorted().stream().filter(Category::active).toList();
        Set<UUID> brandIds = visible.stream()
                .filter(b -> query.brands().isEmpty() || query.brands().contains(b.slug()))
                .map(BrandInfo::id).collect(Collectors.toSet());
        Set<UUID> categoryIds = query.categories().isEmpty() ? null
                : SearchTerms.withDescendants(tree, tree.stream().filter(c -> query.categories().contains(c.slug()))
                        .map(Category::id).collect(Collectors.toSet()));
        Set<UUID> goalIds = query.goals().isEmpty() ? null
                : goals.findAllSorted().stream().filter(g -> g.active() && query.goals().contains(g.slug()))
                        .map(WellnessGoal::id).collect(Collectors.toSet());
        Filter filter = new Filter(terms.parse(query.text(), visible, tree), brandIds, categoryIds, goalIds,
                query.presentations(), query.availabilities(), query.minPrice(), query.maxPrice(),
                PublicationStatus.PUBLISHED);
        return new PageResponse<>(views.cards(search.find(filter, query.sort(), safePage, safeSize), visible),
                safePage, safeSize, search.count(filter));
    }

    @Transactional(readOnly = true)
    public ProductViews.PublicDetail get(String slug) {
        Product product = products.findPublishedBySlug(slug)
                .or(() -> redirects.resolve(ProductService.REDIRECT_TYPE, slug).flatMap(products::findPublishedById))
                .orElseThrow(ApiException::notFound);
        List<BrandInfo> visible = brands.published();
        BrandInfo brand = visible.stream().filter(b -> b.id().equals(product.brandId())).findFirst()
                .orElseThrow(ApiException::notFound);
        List<WellnessGoalService.PublicGoal> ownGoals = goals.findAllSorted().stream()
                .filter(g -> g.active() && product.goalIds().contains(g.id()))
                .map(g -> new WellnessGoalService.PublicGoal(g.name(), g.slug(), g.icon())).toList();
        Set<UUID> visibleIds = visible.stream().map(BrandInfo::id).collect(Collectors.toSet());
        return views.publicDetail(product, brand, path(product.categoryId()), ownGoals,
                views.cards(search.related(product, visibleIds, RELATED), visible));
    }

    @Transactional(readOnly = true)
    public List<ProductViews.PublicCard> featured(String brandSlug) {
        BrandInfo brand = brands.published().stream().filter(b -> b.slug().equals(brandSlug)).findFirst()
                .orElseThrow(ApiException::notFound);
        return views.cards(search.featured(brand.id(), true), List.of(brand));
    }

    @Transactional(readOnly = true)
    public List<ProductViews.PublicCard> featured() {
        List<BrandInfo> visible = brands.published();
        Set<UUID> ids = visible.stream().map(BrandInfo::id).collect(Collectors.toSet());
        return views.cards(search.featured(ids, FEATURED), visible);
    }

    /** De la categoría principal a la del producto, para las migas de pan. */
    private List<ProductViews.Link> path(UUID categoryId) {
        Map<UUID, Category> tree = categories.findAllSorted().stream()
                .collect(Collectors.toMap(Category::id, Function.identity()));
        List<ProductViews.Link> path = new ArrayList<>();
        for (Category c = tree.get(categoryId); c != null; c = tree.get(c.parentId())) {
            path.addFirst(new ProductViews.Link(c.name(), c.slug()));
        }
        return path;
    }
}
