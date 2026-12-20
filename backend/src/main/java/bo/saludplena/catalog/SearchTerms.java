package bo.saludplena.catalog;

import bo.saludplena.brands.BrandDirectory.BrandInfo;
import bo.saludplena.catalog.ProductSearchRepository.Word;
import java.text.Normalizer;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/** Divide lo que escribe la persona en palabras: un producto aparece si coinciden todas. */
@Component
class SearchTerms {

    static final int MAX_LENGTH = 100;
    private static final int MAX_WORDS = 6;
    private static final Pattern MARKS = Pattern.compile("\\p{M}+");

    List<Word> parse(String query, Collection<BrandInfo> brands, List<Category> categories) {
        if (query == null || query.isBlank()) {
            return List.of();
        }
        String text = query.length() > MAX_LENGTH ? query.substring(0, MAX_LENGTH) : query;
        return Pattern.compile("\\s+").splitAsStream(text.strip()).distinct().limit(MAX_WORDS).map(word -> {
            String plain = normalize(word);
            Set<UUID> brandIds = brands.stream().filter(b -> normalize(b.name()).contains(plain))
                    .map(BrandInfo::id).collect(Collectors.toSet());
            Set<UUID> categoryIds = withDescendants(categories, categories.stream()
                    .filter(c -> normalize(c.name()).contains(plain)).map(Category::id).collect(Collectors.toSet()));
            return new Word(word, brandIds, categoryIds);
        }).toList();
    }

    /** Elegir una categoría incluye todo lo que lleva dentro. */
    static Set<UUID> withDescendants(List<Category> tree, Set<UUID> roots) {
        Set<UUID> result = new HashSet<>(roots);
        for (int level = 1; level < CategoryService.MAX_DEPTH; level++) {
            tree.stream().filter(c -> result.contains(c.parentId())).map(Category::id).toList()
                    .forEach(result::add);
        }
        return result;
    }

    private static String normalize(String text) {
        return MARKS.matcher(Normalizer.normalize(text, Normalizer.Form.NFD)).replaceAll("").toLowerCase(Locale.ROOT);
    }
}
