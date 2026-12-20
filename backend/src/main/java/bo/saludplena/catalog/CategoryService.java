package bo.saludplena.catalog;

import bo.saludplena.audit.AuditService;
import bo.saludplena.shared.web.ApiException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Árbol de categorías. Son pocas decenas: se valida con el árbol completo en memoria. */
@Service
class CategoryService {

    static final int MAX_DEPTH = 3;

    record CategoryView(UUID id, String name, String slug, UUID parentId, boolean active, int version) {

        static CategoryView of(Category c) {
            return new CategoryView(c.id(), c.name(), c.slug(), c.parentId(), c.active(), c.version());
        }
    }

    record PublicCategory(String name, String slug, List<PublicCategory> children) {
    }

    private final CategoryRepository categories;
    private final ProductRepository products;
    private final AuditService audit;

    CategoryService(CategoryRepository categories, ProductRepository products, AuditService audit) {
        this.categories = categories;
        this.products = products;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<CategoryView> list() {
        return categories.findAllSorted().stream().map(CategoryView::of).toList();
    }

    @Transactional(readOnly = true)
    public List<PublicCategory> publicTree() {
        return children(categories.findAllSorted().stream().filter(Category::active).toList(), null);
    }

    private static List<PublicCategory> children(List<Category> all, UUID parentId) {
        return all.stream().filter(c -> Objects.equals(c.parentId(), parentId))
                .map(c -> new PublicCategory(c.name(), c.slug(), children(all, c.id()))).toList();
    }

    @Transactional
    public CategoryView create(String name, String slug, UUID parentId) {
        Map<UUID, Category> tree = lockedTree();
        requireParent(tree, parentId, true);
        requireFree(tree, null, name.strip(), slug, parentId);
        requireDepth(tree, parentId, 1);
        Category category = categories.saveAndFlush(
                new Category(name.strip(), slug, parentId, nextPosition(tree, parentId)));
        audit.record("category.created", "category", category.id(), Map.of("name", category.name()));
        return CategoryView.of(category);
    }

    @Transactional
    public CategoryView update(UUID id, String name, String slug, UUID parentId, boolean active, int version) {
        Map<UUID, Category> tree = lockedTree();
        Category category = tree.get(id);
        if (category == null) {
            throw ApiException.notFound();
        }
        if (category.version() != version) {
            throw ApiException.staleVersion();
        }
        boolean moved = !Objects.equals(category.parentId(), parentId);
        requireParent(tree, parentId, active);
        for (UUID ancestor = parentId; ancestor != null; ancestor = tree.get(ancestor).parentId()) {
            if (ancestor.equals(id)) {
                throw ApiException.invalidField("parentId", "Una categoría no puede quedar dentro de sí misma.");
            }
        }
        requireFree(tree, id, name.strip(), slug, parentId);
        if (moved) {
            requireDepth(tree, parentId, height(tree, id));
        }
        if (!active && tree.values().stream().anyMatch(c -> id.equals(c.parentId()) && c.active())) {
            throw ApiException.conflict("CATEGORY_HAS_CHILDREN",
                    "Tiene subcategorías activas. Muévelas o desactívalas primero.");
        }
        if (!active && category.active() && products.countActiveByCategory(id) > 0) {
            throw ApiException.conflict("CATEGORY_HAS_PRODUCTS",
                    "Tiene productos. Cámbialos de categoría o archívalos primero.");
        }
        Map<String, Object> changes = new LinkedHashMap<>();
        change(changes, "name", category.name(), name.strip());
        change(changes, "slug", category.slug(), slug);
        change(changes, "parentId", category.parentId(), parentId);
        change(changes, "active", category.active(), active);
        category.edit(name.strip(), slug, parentId, moved ? nextPosition(tree, parentId) : category.sortOrder(),
                active);
        categories.flush();
        audit.record("category.updated", "category", id, changes);
        return CategoryView.of(category);
    }

    /** Ordena las hermanas de un mismo nivel. */
    @Transactional
    public void reorder(UUID parentId, List<UUID> ids) {
        List<UUID> siblings = lockedTree().values().stream()
                .filter(c -> Objects.equals(c.parentId(), parentId)).map(Category::id).toList();
        if (ids.size() != siblings.size() || !new HashSet<>(ids).equals(new HashSet<>(siblings))) {
            throw ApiException.staleVersion();
        }
        for (int i = 0; i < ids.size(); i++) {
            categories.move(ids.get(i), i + 1);
        }
        audit.record("category.reordered", "category", parentId == null ? "root" : parentId, Map.of());
    }

    private Map<UUID, Category> lockedTree() {
        categories.lockTree();
        return categories.findAllSorted().stream()
                .collect(Collectors.toMap(Category::id, Function.identity(), (a, b) -> a, LinkedHashMap::new));
    }

    private static void requireParent(Map<UUID, Category> tree, UUID parentId, boolean active) {
        if (parentId == null) {
            return;
        }
        Category parent = tree.get(parentId);
        if (parent == null) {
            throw ApiException.invalidField("parentId", "La categoría superior no existe.");
        }
        if (active && !parent.active()) {
            throw ApiException.invalidField("parentId", "La categoría superior está desactivada.");
        }
    }

    private static void requireFree(Map<UUID, Category> tree, UUID id, String name, String slug, UUID parentId) {
        for (Category other : tree.values()) {
            if (other.id().equals(id)) {
                continue;
            }
            if (other.slug().equals(slug)) {
                throw ApiException.invalidField("slug", "Esa dirección ya se usa en otra categoría.");
            }
            if (Objects.equals(other.parentId(), parentId) && other.name().equalsIgnoreCase(name)) {
                throw ApiException.invalidField("name", "Ya existe una categoría con ese nombre en este nivel.");
            }
        }
    }

    private static void requireDepth(Map<UUID, Category> tree, UUID parentId, int height) {
        int depth = height;
        for (UUID ancestor = parentId; ancestor != null; ancestor = tree.get(ancestor).parentId()) {
            depth++;
        }
        if (depth > MAX_DEPTH) {
            throw ApiException.invalidField("parentId", "Las categorías tienen " + MAX_DEPTH + " niveles como máximo.");
        }
    }

    private static int height(Map<UUID, Category> tree, UUID id) {
        return 1 + tree.values().stream().filter(c -> id.equals(c.parentId()))
                .mapToInt(c -> height(tree, c.id())).max().orElse(0);
    }

    private static int nextPosition(Map<UUID, Category> tree, UUID parentId) {
        return 1 + new ArrayList<>(tree.values()).stream().filter(c -> Objects.equals(c.parentId(), parentId))
                .mapToInt(Category::sortOrder).max().orElse(0);
    }

    private static void change(Map<String, Object> changes, String field, Object before, Object after) {
        if (!Objects.equals(before, after)) {
            changes.put(field, Map.of("before", String.valueOf(before), "after", String.valueOf(after)));
        }
    }
}
