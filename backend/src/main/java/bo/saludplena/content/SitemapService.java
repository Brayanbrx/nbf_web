package bo.saludplena.content;

import bo.saludplena.brands.BrandDirectory;
import bo.saludplena.bundles.BundleDirectory;
import bo.saludplena.catalog.ProductCatalog;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;

@Service
class SitemapService {
    private final BrandDirectory brands;
    private final ProductCatalog products;
    private final BundleDirectory bundles;
    private final ContentPageRepository pages;
    private final String origin;
    private final boolean indexable;

    SitemapService(BrandDirectory brands, ProductCatalog products, BundleDirectory bundles,
            ContentPageRepository pages,
            @Value("${saludplena.public-base-url}") String origin, @Value("${SITE_INDEXABLE:false}") boolean indexable) {
        this.brands = brands;
        this.products = products;
        this.bundles = bundles;
        this.pages = pages;
        this.origin = origin.replaceFirst("/+$", "");
        this.indexable = indexable;
    }

    String robots() {
        return indexable ? "User-agent: *\nDisallow: /admin/\nDisallow: /api/\nSitemap: " + origin + "/sitemap.xml\n"
                : "User-agent: *\nDisallow: /\n";
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public String sitemap() {
        var xml = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n")
                .append("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n");
        for (String path : List.of("/", "/marcas", "/productos", "/como-comprar", "/contacto")) {
            add(xml, path);
        }
        var published = brands.published();
        published.forEach(brand -> add(xml, "/marcas/" + brand.slug()));
        products.publishedSlugs(published.stream().map(BrandDirectory.BrandInfo::id).toList())
                .forEach(slug -> add(xml, "/productos/" + slug));
        var offered = bundles.visible();
        if (!offered.isEmpty()) {
            add(xml, "/combos");
            offered.forEach(bundle -> add(xml, "/combos/" + bundle.slug()));
        }
        pages.findAllSorted().stream().filter(ContentPage::published).forEach(page -> add(xml, "/legal/" + page.slug()));
        return xml.append("</urlset>\n").toString();
    }

    private void add(StringBuilder xml, String path) {
        xml.append("<url><loc>").append(HtmlUtils.htmlEscape(origin + path)).append("</loc></url>\n");
    }
}
