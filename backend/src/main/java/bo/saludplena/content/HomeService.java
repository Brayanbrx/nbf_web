package bo.saludplena.content;

import bo.saludplena.audit.AuditService;
import bo.saludplena.content.HomeSection.Type;
import bo.saludplena.media.MediaAsset;
import bo.saludplena.media.MediaImage;
import bo.saludplena.media.MediaPurpose;
import bo.saludplena.media.MediaService;
import bo.saludplena.shared.YoutubeLink;
import bo.saludplena.shared.web.ApiException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class HomeService {
    record HomeItemRequest(@NotBlank @Size(max = 200) String question,
            @NotBlank @Size(max = 2000) String answer) {
    }

    record HomeSectionRequest(@NotNull Type type, @Size(max = 120) String title, @Size(max = 4000) String body,
            @Size(max = 40) String buttonLabel, @Size(max = 200) String imageAlt,
            UUID desktopImageId, UUID mobileImageId,
            @NotNull @Size(max = 30) List<@NotNull @Valid HomeItemRequest> items,
            @NotNull Boolean enabled, @Size(max = 2048) String videoUrl,
            @Size(max = 80) @Pattern(regexp = "^$|[a-z0-9]+(-[a-z0-9]+)*") String productSlug) {
    }

    record UpdateHomeRequest(@NotNull @Valid HomeTheme theme,
            @NotNull @Size(max = 20) List<@NotNull @Valid HomeSectionRequest> sections,
            @NotNull Integer version) {
    }

    record HomeBlock<T>(Type type, String title, String body, String buttonLabel, String imageAlt,
            T desktopImage, T mobileImage, List<HomeSection.HomeItem> items, boolean enabled,
            String videoUrl, String productSlug) {
    }

    record HomeView(HomeTheme theme, List<HomeBlock<MediaAsset>> sections, String heroTitle,
            String heroText, int version) {
    }

    record PublicHome(HomeTheme theme, List<HomeBlock<MediaImage>> sections) {
    }

    private final StoreTextsRepository texts;
    private final MediaService media;
    private final AuditService audit;

    HomeService(StoreTextsRepository texts, MediaService media, AuditService audit) {
        this.texts = texts;
        this.media = media;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public HomeView home() {
        return view(current());
    }

    @Transactional(readOnly = true)
    public PublicHome published() {
        StoreTexts page = current();
        List<HomeSection> visible = page.sections().stream().filter(HomeSection::enabled).toList();
        var images = images(visible);
        return new PublicHome(page.theme(), visible.stream().map(s -> block(page, s,
                image(images.get(s.desktopImageId())), image(images.get(s.mobileImageId())))).toList());
    }

    @Transactional
    public HomeView update(UpdateHomeRequest request) {
        StoreTexts page = current();
        if (request.version() != page.version()) {
            throw ApiException.staleVersion();
        }
        if (request.sections().stream().noneMatch(HomeSectionRequest::enabled)) {
            throw ApiException.invalidField("sections", "Deja al menos una sección visible.");
        }
        var seen = EnumSet.noneOf(Type.class);
        List<HomeSection> layout = new ArrayList<>();
        for (int i = 0; i < request.sections().size(); i++) {
            var s = request.sections().get(i);
            String field = "sections[" + i + "].";
            if (s.type().single() && !seen.add(s.type())) {
                throw ApiException.invalidField(field + "type", "Esta sección solo se admite una vez.");
            }
            if (s.type() == Type.HERO) {
                String title = required(s.title(), field + "title");
                String body = required(s.body(), field + "body");
                if (title.length() > 80) {
                    throw ApiException.invalidField(field + "title", "Escribe hasta 80 caracteres.");
                }
                if (body.length() > 300) {
                    throw ApiException.invalidField(field + "body", "Escribe hasta 300 caracteres.");
                }
                var v = page.values();
                page.edit(new StoreTexts.Values(title, body, v.buyIntro(), v.steps(), v.questions()));
            }
            layout.add(clean(s, field));
        }
        page.layout(request.theme(), layout);
        texts.flush();
        audit.record("settings.home_updated", "settings", "home",
                Map.of("sections", layout.stream().map(s -> s.type().name()).toList()));
        return view(page);
    }

    private HomeSection clean(HomeSectionRequest s, String field) {
        Type type = s.type();
        boolean hero = type == Type.HERO;
        boolean banner = hero || type == Type.BANNER;
        boolean video = type == Type.VIDEO;
        boolean product = type == Type.SPOTLIGHT;
        boolean list = type == Type.FAQ || type == Type.HIGHLIGHTS || type == Type.STEPS || type == Type.STATS;
        if (!type.single() && !product && type != Type.FAQ) {
            required(s.title(), field + "title");
        }
        if (type == Type.STORY) {
            required(s.body(), field + "body");
        }
        if (list && s.items().isEmpty()) {
            throw ApiException.invalidField(field + "items", "Añade al menos un elemento.");
        }
        String url = video ? YoutubeLink.canonical(required(s.videoUrl(), field + "videoUrl"))
                .orElseThrow(() -> ApiException.invalidField(field + "videoUrl", "Pega el enlace de un video de YouTube.")) : null;
        UUID desktop = banner || video || product || type == Type.STORY ? s.desktopImageId() : null;
        UUID mobile = banner ? s.mobileImageId() : null;
        media.requirePurpose(desktop, MediaPurpose.BANNER_DESKTOP, field + "desktopImageId");
        media.requirePurpose(mobile, MediaPurpose.BANNER_MOBILE, field + "mobileImageId");
        String alt = !video && (desktop != null || mobile != null) ? required(s.imageAlt(), field + "imageAlt") : null;
        return new HomeSection(type, hero ? null : text(s.title()), hero || type == Type.FAQ ? null : text(s.body()),
                banner || product || type == Type.CONTACT ? text(s.buttonLabel()) : null, alt, desktop, mobile,
                list || product ? s.items().stream().map(item ->
                        new HomeSection.HomeItem(item.question().strip(), item.answer().strip())).toList() : List.of(),
                s.enabled(), url, product ? text(s.productSlug()) : null);
    }

    private static String text(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private static String required(String value, String field) {
        if (text(value) == null) {
            throw ApiException.invalidField(field, "Completa este campo.");
        }
        return value.strip();
    }

    private StoreTexts current() {
        return texts.findById(StoreTexts.ID).orElseThrow();
    }

    private Map<UUID, MediaAsset> images(List<HomeSection> sections) {
        return media.find(sections.stream().flatMap(s -> Stream.of(s.desktopImageId(), s.mobileImageId())).toList());
    }

    private static MediaImage image(MediaAsset asset) {
        return asset == null ? null : asset.image();
    }

    private static <T> HomeBlock<T> block(StoreTexts page, HomeSection s, T desktop, T mobile) {
        boolean hero = s.type() == Type.HERO;
        return new HomeBlock<>(s.type(), hero ? page.values().heroTitle() : s.title(),
                hero ? page.values().heroText() : s.body(), s.buttonLabel(), s.imageAlt(),
                desktop, mobile, s.items(), s.enabled(), s.videoUrl(), s.productSlug());
    }

    private HomeView view(StoreTexts page) {
        var images = images(page.sections());
        return new HomeView(page.theme(), page.sections().stream().map(s ->
                block(page, s, images.get(s.desktopImageId()), images.get(s.mobileImageId()))).toList(),
                page.values().heroTitle(), page.values().heroText(), page.version());
    }
}
