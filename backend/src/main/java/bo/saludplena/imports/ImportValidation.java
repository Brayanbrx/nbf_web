package bo.saludplena.imports;

import bo.saludplena.brands.BrandDirectory;
import bo.saludplena.brands.BrandDirectory.BrandInfo;
import bo.saludplena.brands.BrandStatus;
import bo.saludplena.catalog.Availability;
import bo.saludplena.catalog.CatalogExport;
import bo.saludplena.catalog.CatalogExport.Entry;
import bo.saludplena.catalog.CatalogImport;
import bo.saludplena.catalog.Presentation;
import bo.saludplena.imports.WorkbookReader.Line;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

@Component
class ImportValidation {
    record Key(String brand, String sku) {
        static Key of(String brand, String sku) {
            return new Key(brand.toLowerCase(Locale.ROOT), sku.toUpperCase(Locale.ROOT));
        }
        static Key of(Line line) {
            return of(line.cells().get(0), line.cells().get(1));
        }
    }

    record Result(Line source, Entry previous, String action, String name, String currency,
            BigDecimal base, BigDecimal price, String reason) {}

    private final BrandDirectory directory;
    private final CatalogExport catalog;

    ImportValidation(BrandDirectory directory, CatalogExport catalog) {
        this.directory = directory;
        this.catalog = catalog;
    }

    List<Result> review(List<Line> lines) {
        var counts = lines.stream().collect(Collectors.groupingBy(Key::of, Collectors.counting()));
        Map<Key, Entry> current = new HashMap<>();
        catalog.forEach(entry -> {
            Key key = Key.of(entry.brand(), entry.sku());
            if (counts.containsKey(key)) current.put(key, entry);
        });
        var brands = directory.all().stream().collect(Collectors.toMap(
                brand -> brand.name().toLowerCase(Locale.ROOT), Function.identity()));
        var options = catalog.activeOptions();
        return lines.stream().map(line -> {
            Key key = Key.of(line);
            return check(line, current.get(key), brands.get(key.brand()), options, counts.get(key) > 1);
        }).toList();
    }

    private Result check(Line line, Entry old, BrandInfo brand, CatalogExport.Options options, boolean duplicate) {
        var cells = line.cells();
        List<String> errors = new ArrayList<>();
        if (!line.error().isEmpty()) errors.add(line.error());
        if (duplicate) errors.add("Marca y código repetidos en el archivo.");
        if (brand == null) errors.add("La marca no existe.");
        if (!CatalogExport.validCode(Key.of(line).sku())) errors.add("Código inválido o vacío.");
        String[] prior = old == null ? new String[cells.size()] : CatalogWorkbook.values(old);
        String name = cells.get(2).isEmpty() ? Objects.toString(prior[2], "") : cells.get(2);
        if (name.isEmpty() || name.length() > 120) errors.add("Escribe un nombre de hasta 120 caracteres.");
        if (old == null && brand != null && brand.status() == BrandStatus.ARCHIVED) errors.add("Marca archivada.");
        String category = cells.get(3);
        if (!category.isEmpty() && !category.equals(prior[3]) && !contains(options.categories(), category)) {
            errors.add("La ruta de categoría no existe o está inactiva.");
        }
        String currency = brand == null ? null : brand.priceCurrency().name();
        if (!cells.get(4).isEmpty() && !cells.get(4).equalsIgnoreCase(currency)) errors.add("Revisa la moneda de la marca.");
        BigDecimal base = old == null ? null : old.basePrice();
        String input = cells.get(5).replace(',', '.');
        if (!input.isEmpty()) {
            if (!input.matches("[0-9]{1,7}(\\.[0-9]{1,2})?") || new BigDecimal(input).signum() <= 0) {
                errors.add("Precio base inválido. Usa hasta siete enteros y dos decimales.");
            } else {
                base = new BigDecimal(input).setScale(2);
            }
        }
        BigDecimal price = null;
        if (base != null && brand != null) {
            price = CatalogExport.previewPrice(base, brand.exchangeRate());
            if (price == null) errors.add("El precio en Bs está fuera del rango permitido.");
        }
        option(errors, cells, 7, Set.of("Disponible", "A pedido", "Agotado"));
        option(errors, cells, 8, Set.of("Cápsulas", "Polvo", "Bebida", "Crema", "Otra"));
        option(errors, cells, 16, Set.of("Sí", "No"));
        if (!cells.get(10).isEmpty() && !cells.get(10).equals(prior[10])) {
            String[] goals = cells.get(10).split(";", -1);
            if (goals.length > 20 || Arrays.stream(goals).anyMatch(g -> !contains(options.goals(), g.strip()))) {
                errors.add("Revisa los objetivos activos y sepáralos con punto y coma.");
            }
        }
        for (var limit : Map.of(9, 80, 13, 2000, 14, 2000, 15, 1000).entrySet()) {
            if (cells.get(limit.getKey()).length() > limit.getValue()) {
                errors.add(CatalogWorkbook.HEADERS.get(limit.getKey()) + " supera el largo permitido.");
            }
        }
        if (old == null) {
            errors.addAll(CatalogImport.missingPermissions(true, true, base != null, isYes(cells.get(16))));
        }
        if (!errors.isEmpty()) {
            return rejected(line, old, name, currency, errors);
        }
        if (old == null) {
            return new Result(line, null, "CREATE", name, currency, base, price,
                    "Nuevo borrador. Revisa los datos y las fotos antes de publicar.");
        }
        List<String> changes = new ArrayList<>();
        for (int i : new int[] {2, 3, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16}) {
            String next = i == 5 && base != null ? base.toPlainString() : cells.get(i);
            if (!next.isEmpty() && !next.equals(prior[i])) changes.add(CatalogWorkbook.HEADERS.get(i));
        }
        boolean priced = changes.contains(CatalogWorkbook.HEADERS.get(5));
        boolean featured = changes.contains(CatalogWorkbook.HEADERS.get(16));
        errors.addAll(CatalogImport.missingPermissions(false,
                changes.size() > (priced ? 1 : 0) + (featured ? 1 : 0), priced, featured));
        if (!errors.isEmpty()) {
            return rejected(line, old, name, currency, errors);
        }
        return new Result(line, old, changes.isEmpty() ? "UNCHANGED" : "UPDATE", name, currency,
                base, price, String.join(", ", changes));
    }

    /** Lo que se guardará. Las celdas vacías van como {@code null}: conservan el dato actual. */
    static CatalogImport.Row toRow(List<String> cells, UUID productId, Integer version, String name,
            BigDecimal base, BigDecimal price) {
        return new CatalogImport.Row(productId, version, cells.get(0), cells.get(1).toUpperCase(Locale.ROOT), name,
                text(cells, 3), cells.get(5).isEmpty() ? null : base, price,
                labelled(Availability.values(), CatalogWorkbook::label, cells.get(7)),
                labelled(Presentation.values(), CatalogWorkbook::label, cells.get(8)), text(cells, 9),
                cells.get(10).isEmpty() ? null : Arrays.stream(cells.get(10).split(";")).map(String::strip).toList(),
                text(cells, 11), text(cells, 12), text(cells, 13), text(cells, 14), text(cells, 15),
                cells.get(16).isEmpty() ? null : isYes(cells.get(16)));
    }

    private static String text(List<String> cells, int index) {
        return cells.get(index).isEmpty() ? null : cells.get(index);
    }

    private static <E> E labelled(E[] values, Function<E, String> label, String text) {
        return Arrays.stream(values).filter(v -> label.apply(v).equalsIgnoreCase(text)).findFirst().orElse(null);
    }

    private static boolean isYes(String text) {
        return text.equalsIgnoreCase("Sí");
    }

    private static Result rejected(Line line, Entry old, String name, String currency, List<String> errors) {
        return new Result(line, old, "ERROR", name, currency, null, null, String.join(" ", errors));
    }

    private static boolean contains(Set<String> choices, String value) {
        return choices.stream().anyMatch(value::equalsIgnoreCase);
    }

    private static void option(List<String> errors, List<String> cells, int index, Set<String> allowed) {
        if (!cells.get(index).isEmpty() && !contains(allowed, cells.get(index))) {
            errors.add("Revisa la columna " + CatalogWorkbook.HEADERS.get(index) + ".");
        }
    }
}
