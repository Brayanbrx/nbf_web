package bo.saludplena.content;

import bo.saludplena.audit.AuditService;
import bo.saludplena.bundles.BundleDirectory;
import bo.saludplena.shared.web.ApiException;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Ajustes del sitio y páginas legales. */
@Service
class ContentService {

    record SettingsView(String siteName, String whatsapp, String email, String city, String address,
            String openingHours, String about, String facebookUrl, String instagramUrl, String tiktokUrl,
            int version) {
    }

    record TextsView(String heroTitle, String heroText, String buyIntro, List<StoreTexts.Item> steps,
            List<StoreTexts.Item> questions, int version) {
    }

    record PageView(String slug, String title, String body, boolean published, Instant updatedAt, int version) {

        static PageView of(ContentPage p) {
            return new PageView(p.slug(), p.title(), p.body(), p.published(), p.updatedAt(), p.version());
        }
    }

    record PageLink(String title, String slug) {
    }

    record PublicPage(String title, String slug, String body, Instant updatedAt) {
    }

    /** @param bundles hay algún combo a la venta: la tienda muestra su enlace */
    record PublicSettings(String siteName, String whatsapp, String email, String city, String address,
            String openingHours, String about, String facebookUrl, String instagramUrl, String tiktokUrl,
            OrderRules.Rules orders, List<PageLink> pages, boolean bundles, StoreTexts.Values texts) {
    }

    /** Marca que llevan los borradores donde falta un dato del negocio. */
    private static final String PENDING = "[completar";

    private final SiteSettingsRepository settings;
    private final StoreTextsRepository texts;
    private final ContentPageRepository pages;
    private final OrderRules orderRules;
    private final BundleDirectory bundles;
    private final AuditService audit;

    ContentService(SiteSettingsRepository settings, StoreTextsRepository texts, ContentPageRepository pages,
            OrderRules orderRules, BundleDirectory bundles, AuditService audit) {
        this.settings = settings;
        this.texts = texts;
        this.pages = pages;
        this.orderRules = orderRules;
        this.bundles = bundles;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public SettingsView settings() {
        return view(current());
    }

    @Transactional(readOnly = true)
    public PublicSettings publicSettings() {
        SiteSettings.Values v = current().values();
        List<PageLink> links = pages.findAllSorted().stream().filter(ContentPage::published)
                .map(p -> new PageLink(p.title(), p.slug())).toList();
        StoreTexts page = currentTexts();
        StoreTexts.Values visibleTexts = page.values();
        if (page.sections().stream().noneMatch(s -> s.enabled() && s.type() == HomeSection.Type.HERO)) {
            visibleTexts = new StoreTexts.Values(v.siteName(), "", visibleTexts.buyIntro(),
                    visibleTexts.steps(), visibleTexts.questions());
        }
        return new PublicSettings(v.siteName(), v.whatsapp(), v.email(), v.city(), v.address(), v.openingHours(),
                v.about(), v.facebookUrl(), v.instagramUrl(), v.tiktokUrl(), orderRules.rules(), links,
                !bundles.visible().isEmpty(), visibleTexts);
    }

    @Transactional
    public SettingsView updateSettings(SiteSettings.Values values, int version) {
        if (values.siteName().matches("(?s).*[\\p{Cc}\\p{Zl}\\p{Zp}].*")) {
            throw ApiException.invalidField("siteName", "Escribe el nombre del sitio en una sola línea.");
        }
        SiteSettings site = current();
        if (site.version() != version) {
            throw ApiException.staleVersion();
        }
        Map<String, Object> changes = changes(site.values(), values);
        site.edit(values);
        settings.flush();
        audit.record("settings.updated", "settings", "site", changes);
        return view(site);
    }

    @Transactional(readOnly = true)
    public TextsView texts() {
        return view(currentTexts());
    }

    @Transactional
    public TextsView updateTexts(StoreTexts.Values values, int version) {
        StoreTexts current = currentTexts();
        if (current.version() != version) {
            throw ApiException.staleVersion();
        }
        Map<String, Object> changes = new LinkedHashMap<>();
        put(changes, "heroTitle", current.values().heroTitle(), values.heroTitle());
        put(changes, "heroText", current.values().heroText(), values.heroText());
        put(changes, "buyIntro", current.values().buyIntro(), values.buyIntro());
        changes.put("stepsChanged", !current.values().steps().equals(values.steps()));
        changes.put("questionsChanged", !current.values().questions().equals(values.questions()));
        current.edit(values);
        texts.flush();
        audit.record("texts.updated", "settings", "texts", changes);
        return view(current);
    }

    @Transactional(readOnly = true)
    public List<PageView> pages() {
        return pages.findAllSorted().stream().map(PageView::of).toList();
    }

    @Transactional(readOnly = true)
    public PublicPage publicPage(String slug) {
        return pages.findById(slug).filter(ContentPage::published)
                .map(p -> new PublicPage(p.title(), p.slug(), p.body(), p.updatedAt()))
                .orElseThrow(ApiException::notFound);
    }

    @Transactional
    public PageView updatePage(String slug, String title, String body, boolean published, int version) {
        ContentPage page = pages.findById(slug).orElseThrow(ApiException::notFound);
        if (page.version() != version) {
            throw ApiException.staleVersion();
        }
        if (published && body.contains(PENDING)) {
            throw ApiException.invalidField("body", "Completa lo que está entre corchetes antes de publicar.");
        }
        Map<String, Object> changes = Map.of(
                "title", title.strip(),
                "textChanged", !page.body().equals(body),
                "published", Map.of("before", page.published(), "after", published));
        page.edit(title.strip(), body, published);
        pages.flush();
        audit.record("page.updated", "page", slug, changes);
        return PageView.of(page);
    }

    private SiteSettings current() {
        return settings.findById(SiteSettings.ID).orElseThrow();
    }

    private StoreTexts currentTexts() {
        return texts.findById(StoreTexts.ID).orElseThrow();
    }

    private static TextsView view(StoreTexts texts) {
        StoreTexts.Values v = texts.values();
        return new TextsView(v.heroTitle(), v.heroText(), v.buyIntro(), v.steps(), v.questions(), texts.version());
    }

    private static SettingsView view(SiteSettings site) {
        SiteSettings.Values v = site.values();
        return new SettingsView(v.siteName(), v.whatsapp(), v.email(), v.city(), v.address(), v.openingHours(),
                v.about(), v.facebookUrl(), v.instagramUrl(), v.tiktokUrl(), site.version());
    }

    /** Solo lo que cambia. Son datos públicos del negocio, no de clientes. */
    private static Map<String, Object> changes(SiteSettings.Values before, SiteSettings.Values after) {
        Map<String, Object> changes = new LinkedHashMap<>();
        put(changes, "siteName", before.siteName(), after.siteName());
        put(changes, "whatsapp", before.whatsapp(), after.whatsapp());
        put(changes, "email", before.email(), after.email());
        put(changes, "city", before.city(), after.city());
        put(changes, "address", before.address(), after.address());
        put(changes, "openingHours", before.openingHours(), after.openingHours());
        put(changes, "about", before.about(), after.about());
        put(changes, "facebookUrl", before.facebookUrl(), after.facebookUrl());
        put(changes, "instagramUrl", before.instagramUrl(), after.instagramUrl());
        put(changes, "tiktokUrl", before.tiktokUrl(), after.tiktokUrl());
        return changes;
    }

    private static void put(Map<String, Object> changes, String field, String before, String after) {
        if (!Objects.equals(before, after)) {
            changes.put(field, Map.of("before", Objects.toString(before, ""), "after", Objects.toString(after, "")));
        }
    }
}
