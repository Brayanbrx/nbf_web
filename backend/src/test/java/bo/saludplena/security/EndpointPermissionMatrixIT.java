package bo.saludplena.security;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiIntegrationTest;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.test.web.servlet.result.MockMvcResultMatchers;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/**
 * Matriz endpoint → permiso (F2.05), generada a partir del código: cualquier endpoint nuevo del panel sin
 * permiso declarado, o con uno que no está en el catálogo, rompe esta prueba.
 */
class EndpointPermissionMatrixIT extends ApiIntegrationTest {

    private static final Pattern AUTHORITY = Pattern.compile("hasAuthority\\('([^']+)'\\)");

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    RequestMappingHandlerMapping mapping;

    private record Endpoint(HttpMethod method, String path) implements Comparable<Endpoint> {

        @Override
        public int compareTo(Endpoint other) {
            return (path + method).compareTo(other.path + other.method);
        }

        String concretePath() {
            return path.replaceAll("\\{[^}]+}", "00000000-0000-4000-8000-0000000000ff");
        }
    }

    private Map<Endpoint, HandlerMethod> endpoints(String prefix) {
        Map<Endpoint, HandlerMethod> result = new TreeMap<>();
        mapping.getHandlerMethods().forEach((info, handler) -> info.getPatternValues().stream()
                .filter(path -> path.startsWith(prefix))
                .forEach(path -> {
                    for (RequestMethod method : info.getMethodsCondition().getMethods()) {
                        result.put(new Endpoint(method.asHttpMethod(), path), handler);
                    }
                }));
        return result;
    }

    @Test
    void everyPanelEndpointRequiresAKnownPermission() throws Exception {
        Set<String> catalog = Set.copyOf(jdbc.sql("SELECT code FROM permissions").query(String.class).list());
        Map<Endpoint, HandlerMethod> endpoints = endpoints("/api/v1/admin/");
        assertThat(endpoints).isNotEmpty();
        StringBuilder table = new StringBuilder("""
                # Matriz de permisos del panel

                Generada por `EndpointPermissionMatrixIT` en `scripts/test.sh`; no editar a mano. La prueba comprueba
                en cada endpoint: sin sesión → 401, con sesión y sin el permiso → 403, cliente → 403.

                | Método | Ruta | Permiso |
                | --- | --- | --- |
                """);
        endpoints.forEach((endpoint, handler) -> {
            PreAuthorize rule = handler.getMethodAnnotation(PreAuthorize.class);
            assertThat(rule).as("%s sin @PreAuthorize", endpoint).isNotNull();
            Set<String> permissions = new TreeSet<>();
            Matcher matcher = AUTHORITY.matcher(rule.value());
            while (matcher.find()) {
                permissions.add(matcher.group(1));
            }
            assertThat(permissions).as("%s sin permiso", endpoint).isNotEmpty();
            assertThat(catalog).as("%s usa permisos fuera del catálogo", endpoint).containsAll(permissions);
            table.append("| %s | `%s` | `%s` |%n".formatted(
                    endpoint.method(), endpoint.path(), String.join("` y `", permissions)).replace("\r", ""));
        });
        Path out = Path.of("target", "openapi", "permissions.md");
        Files.createDirectories(out.getParent());
        Files.writeString(out, table, StandardCharsets.UTF_8);
    }

    @Test
    void panelEndpointsRejectAnonymousUsersWithoutPermissionAndCustomers() {
        ApiClient anonymous = browser();
        ApiClient noPermissions = loggedInAdmin(createUserWith());
        ApiClient customer = loggedInCustomer();
        endpoints("/api/v1/admin/").forEach((endpoint, handler) -> {
            anonymous.send(endpoint.method(), endpoint.concretePath(), null).expect(401, "UNAUTHENTICATED");
            customer.send(endpoint.method(), endpoint.concretePath(), null).expect(403, "FORBIDDEN");
            if (Stream.of(handler.getMethodParameters()).anyMatch(p -> p.getParameterType() == MultipartFile.class)) {
                if (endpoint.path().equals("/api/v1/admin/imports")) {
                    noPermissions.workbook("prueba.xlsx", new byte[] {1}).expect(403, "FORBIDDEN");
                } else if (endpoint.path().equals("/api/v1/admin/imports/photos")) {
                    noPermissions.photoZip(UUID.randomUUID().toString(), new byte[] {1}).expect(403, "FORBIDDEN");
                } else {
                    noPermissions.upload("LOGO", "logo.png", new byte[] {1}).expect(403, "FORBIDDEN");
                }
                return;
            }
            // Con cuerpo vacío válido como JSON: el permiso se comprueba aunque los datos no sean correctos.
            int status = noPermissions.send(endpoint.method(), endpoint.concretePath(), null).response().getStatus();
            assertThat(status).as("%s sin permiso", endpoint).isIn(400, 403);
            assertThat(noPermissions.send(endpoint.method(), endpoint.concretePath(), VALID_BODY).response().getStatus())
                    .as("%s sin permiso", endpoint).isEqualTo(403);
        });
    }

    private static final Map<String, Object> THEME = Map.of("primaryColor", "#111111", "secondaryColor", "#111111",
            "accentColor", "#111111", "backgroundColor", "#ffffff", "textColor", "#111111", "font", "SANS",
            "radius", "NONE");

    /** Campos válidos para todos los cuerpos del panel, así la validación no oculta la falta de permiso. */
    private static final Map<String, Object> VALID_BODY = Map.ofEntries(
            Map.entry("username", "prueba"), Map.entry("email", "prueba@saludplena.test"),
            Map.entry("fullName", "Prueba"), Map.entry("name", "Prueba"), Map.entry("description", ""),
            Map.entry("roleId", "00000000-0000-4000-8000-0000000000ff"), Map.entry("enabled", true),
            Map.entry("version", 0), Map.entry("permissions", Set.of("users.read")), Map.entry("query", "Prueba"),
            Map.entry("slug", "prueba"), Map.entry("priceCurrency", "USD"), Map.entry("exchangeRate", "9.80"),
            Map.entry("brandId", "00000000-0000-4000-8000-0000000000ff"), Map.entry("sku", "P-1"),
            Map.entry("basePrice", "10.00"), Map.entry("presentation", "OTHER"),
            Map.entry("availability", "AVAILABLE"), Map.entry("goalIds", Set.of()), Map.entry("images", Set.of()),
            Map.entry("productIds", Set.of()), Map.entry("confirmLargeChange", true), Map.entry("active", true), Map.entry("icon", "GENERAL"),
            Map.entry("ids", Set.of()), Map.entry("sections", Set.of()), Map.entry("theme", THEME),
            Map.entry("primaryColor", "#111111"), Map.entry("secondaryColor", "#111111"),
            Map.entry("accentColor", "#111111"), Map.entry("backgroundColor", "#ffffff"),
            Map.entry("textColor", "#111111"), Map.entry("font", "SANS"), Map.entry("radius", "NONE"),
            Map.entry("siteName", "Prueba"), Map.entry("title", "Prueba"), Map.entry("body", "Prueba"),
            Map.entry("published", false), Map.entry("heroTitle", "Prueba"), Map.entry("heroText", "Prueba"),
            Map.entry("buyIntro", "Prueba"), Map.entry("questions", Set.of()),
            Map.entry("steps", Set.of(Map.of("title", "Prueba", "text", "Prueba"))),
            Map.entry("lines", Set.of(Map.of("productId", "00000000-0000-4000-8000-0000000000ff", "quantity", 1))),
            Map.entry("currentPrices", false), Map.entry("shippingAmount", "0"), Map.entry("reason", "Prueba"),
            Map.entry("amount", "10.00"), Map.entry("imageId", "00000000-0000-4000-8000-0000000000ff"),
            Map.entry("requestHours", 72), Map.entry("quoteHours", 24), Map.entry("paymentHours", 48),
            Map.entry("accessDays", 7), Map.entry("maxQuantity", 99), Map.entry("maxProducts", 30),
            Map.entry("nameRequired", false), Map.entry("phoneRequired", false),
            Map.entry("cashEnabled", true), Map.entry("method", "BANK"),
            Map.entry("dailyEnabled", true), Map.entry("dailyAt", "02:30"), Map.entry("keepDaily", 7),
            Map.entry("keepWeekly", 4), Map.entry("keepDays", 30), Map.entry("items", Set.of()),
            Map.entry("pricingMode", "SUM_OF_ITEMS"));

    @Test
    void customerEndpointsRejectAnonymousAndPanelUsers() {
        ApiClient anonymous = browser();
        ApiClient admin = loggedInAdmin(createAdmin());
        endpoints("/api/v1/customer/").keySet().stream()
                .filter(endpoint -> !endpoint.path().startsWith("/api/v1/customer/auth/"))
                .forEach(endpoint -> {
                    anonymous.send(endpoint.method(), endpoint.concretePath(), null).expect(401, "UNAUTHENTICATED");
                    admin.send(endpoint.method(), endpoint.concretePath(), null).expect(403, "FORBIDDEN");
                });
    }

    /** El servidor no debe llegar a leer el archivo: Tomcat lo guardaría en disco antes de saber quién lo envía. */
    @Test
    void filesAreOnlyAcceptedByTheUploadEndpointAndAfterCsrf() throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "a.png", "image/png", new byte[] {1});
        for (String path : List.of("/api/v1/auth/login", "/api/v1/public/brands", "/api/v1/customer/auth/login",
                "/api/v1/admin/media/", "/api/v1/admin/brands")) {
            mvc.perform(MockMvcRequestBuilders.multipart(path).file(file))
                    .andExpect(MockMvcResultMatchers.status().isUnsupportedMediaType());
            mvc.perform(MockMvcRequestBuilders.multipart(HttpMethod.GET, path).file(file))
                    .andExpect(MockMvcResultMatchers.status().isUnsupportedMediaType());
        }
        ApiClient anonymous = browser();
        anonymous.upload("LOGO", "logo.png", new byte[] {1}).expect(401, "UNAUTHENTICATED");
        // El token CSRF enviado como campo del formulario no vale: leerlo obligaría a procesar el archivo.
        mvc.perform(MockMvcRequestBuilders.multipart("/api/v1/admin/media").file(file)
                        .cookie(anonymous.cookie("XSRF-TOKEN"))
                        .param("_csrf", anonymous.cookie("XSRF-TOKEN").getValue()))
                .andExpect(MockMvcResultMatchers.status().isForbidden());
    }

    @Test
    void unknownPrivateRoutesAreDeniedByDefault() {
        browser().get("/api/v1/no-declarada").expect(401);
        loggedInAdmin(createAdmin()).get("/api/v1/no-declarada").expect(403);
    }
}
