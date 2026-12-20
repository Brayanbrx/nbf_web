package bo.saludplena.bundles;

import bo.saludplena.bundles.BundleDirectory.BundleInfo;
import bo.saludplena.catalog.Availability;
import bo.saludplena.media.MediaImage;
import bo.saludplena.shared.web.ApiException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/public/bundles")
@Tag(name = "Combos públicos")
class PublicBundleController {

    @io.swagger.v3.oas.annotations.media.Schema(name = "BundleBrand")
    record Brand(String name, String slug) {
    }

    /** @param unitPrice precio del producto suelto */
    @io.swagger.v3.oas.annotations.media.Schema(name = "PublicBundleItem")
    record Item(String name, String slug, Brand brand, String netContent, int quantity, String unitPrice,
            Availability availability, MediaImage image) {
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "PublicBundlePhoto")
    record Photo(MediaImage image, String alt) {
    }

    /**
     * @param slug          siempre la dirección vigente: si difiere de la pedida, la tienda redirige con 301
     * @param separatePrice lo que cuestan sus productos por separado
     */
    record PublicBundle(String name, String slug, String sku, String description, String price, String separatePrice,
            String currency, Availability availability, List<Photo> images, List<Item> items) {

        static PublicBundle of(BundleInfo b) {
            return new PublicBundle(b.name(), b.slug(), b.sku(), b.description(), b.price().toPlainString(),
                    b.separatePrice().toPlainString(), "BOB", b.availability(),
                    b.photos().stream().map(p -> new Photo(p.image(), p.alt())).toList(),
                    b.components().stream().map(c -> new Item(c.product().name(), c.product().slug(),
                            new Brand(c.product().brandName(), c.product().brandSlug()), c.product().netContent(),
                            c.quantity(), c.product().price().toPlainString(), c.product().availability(),
                            c.product().image())).toList());
        }
    }

    private final BundleDirectory bundles;

    PublicBundleController(BundleDirectory bundles) {
        this.bundles = bundles;
    }

    @GetMapping
    @Operation(summary = "Combos de la tienda; con brand, solo los que llevan únicamente productos de esa marca")
    List<PublicBundle> list(@RequestParam(defaultValue = "") String brand) {
        return bundles.visible().stream()
                .filter(b -> brand.isEmpty()
                        || b.components().stream().allMatch(c -> c.product().brandSlug().equals(brand)))
                .map(PublicBundle::of).toList();
    }

    @GetMapping("/{slug}")
    @Operation(summary = "Ficha de un combo; acepta direcciones antiguas y devuelve la vigente")
    PublicBundle get(@PathVariable String slug) {
        BundleInfo found = bundles.findBySlugs(List.of(slug)).get(slug);
        if (found == null) {
            throw ApiException.notFound();
        }
        return PublicBundle.of(found);
    }
}
