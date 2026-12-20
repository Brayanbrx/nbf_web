package bo.saludplena.security;

import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.security.web.context.RequestAttributeSecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.session.web.http.CookieSerializer;
import org.springframework.session.web.http.DefaultCookieSerializer;

/**
 * Seguridad de la API: sesiones de servidor, CSRF por cookie y autorización denegada por defecto.
 *
 * <p>Aquí se separan los espacios de cada identidad; el permiso concreto de cada operación del panel se
 * declara con {@code @PreAuthorize} en su controlador ({@code EndpointPermissionMatrixIT} lo comprueba).
 */
@Configuration(proxyBeanMethods = false)
@EnableMethodSecurity
class SecurityConfig {

    /** {@code __Host-}: el navegador exige Secure, Path=/ y sin Domain, es decir, solo este host. */
    @Bean
    CookieSerializer sessionCookie() {
        DefaultCookieSerializer cookie = new DefaultCookieSerializer();
        cookie.setCookieName("__Host-SESSION");
        cookie.setCookiePath("/");
        cookie.setUseHttpOnlyCookie(true);
        cookie.setUseSecureCookie(true);
        cookie.setSameSite("Lax");
        return cookie;
    }

    /** Cookie {@code XSRF-TOKEN} legible por Angular, que la devuelve en {@code X-XSRF-TOKEN}. */
    @Bean
    CookieCsrfTokenRepository csrfTokenRepository() {
        CookieCsrfTokenRepository repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
        repository.setCookiePath("/");
        repository.setCookieCustomizer(cookie -> cookie.secure(true).sameSite("Lax"));
        return repository;
    }

    @Bean
    SecurityFilterChain apiSecurity(
            HttpSecurity http,
            CookieCsrfTokenRepository csrfTokens,
            SecurityProblemWriter problems,
            List<PrincipalStateLoader> loaders,
            @Value("${saludplena.session.absolute-timeout}") Duration absoluteTimeout) throws Exception {
        Map<PrincipalType, PrincipalStateLoader> byType = new EnumMap<>(PrincipalType.class);
        loaders.forEach(loader -> byType.put(loader.type(), loader));

        // El token viaja solo en cookie y cabecera, nunca en el cuerpo de una respuesta: no aplica BREACH
        // y basta comparar el valor sin enmascarar.
        CsrfTokenRequestAttributeHandler csrfHandler = new CsrfTokenRequestAttributeHandler() {
            /** Solo la cabecera: buscarlo en los parámetros leería el cuerpo, y sus archivos, de un anónimo. */
            @Override
            public String resolveCsrfTokenValue(HttpServletRequest request, CsrfToken csrfToken) {
                return request.getHeader(csrfToken.getHeaderName());
            }
        };

        return http
                .csrf(csrf -> csrf.csrfTokenRepository(csrfTokens).csrfTokenRequestHandler(csrfHandler)
                        // Solo suma uno a un total anónimo y se envía al salir de la página, sin tiempo de pedir
                        // el token. No lee la sesión ni cambia nada de nadie.
                        .ignoringRequestMatchers("/api/v1/public/events/**"))
                // La sesión la gestiona SessionManager. Con el filtro de Spring activo, cada petición contaría
                // como un inicio de sesión: rotaría el ID y el token CSRF, y fallaría la siguiente mutación.
                .sessionManagement(AbstractHttpConfigurer::disable)
                .securityContext(context ->
                        context.securityContextRepository(new RequestAttributeSecurityContextRepository()))
                .addFilterBefore(new MultipartGuardFilter(problems), CsrfFilter.class)
                .addFilterBefore(new SessionAuthenticationFilter(byType, absoluteTimeout),
                        AnonymousAuthenticationFilter.class)
                .requestCache(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                // Las cabeceras de seguridad comunes las pone el gateway; aquí solo "no-store".
                .headers(headers -> headers.defaultsDisabled().cacheControl(Customizer.withDefaults()))
                .exceptionHandling(errors -> errors.authenticationEntryPoint(problems).accessDeniedHandler(problems))
                .authorizeHttpRequests(requests -> requests
                        .dispatcherTypeMatchers(DispatcherType.ERROR, DispatcherType.ASYNC).permitAll()
                        // Puerto interno 8081; el gateway no lo enruta.
                        .requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
                        // Solo existen si springdoc está habilitado o en el perfil dev.
                        .requestMatchers("/api/v3/api-docs/**", "/api/v3/api-docs.yaml",
                                "/api/swagger-ui.html", "/api/swagger-ui/**", "/api/v1/dev/**").permitAll()
                        .requestMatchers("/api/v1/public/**").permitAll()
                        // Acceso del personal
                        .requestMatchers("/api/v1/auth/csrf", "/api/v1/auth/login").permitAll()
                        .requestMatchers("/api/v1/auth/**").hasAnyRole("ADMIN", "ADMIN_RESTRICTED")
                        .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                        // Acceso de clientes
                        .requestMatchers("/api/v1/customer/auth/**").permitAll()
                        .requestMatchers("/api/v1/customer/**").hasRole("CUSTOMER")
                        .anyRequest().denyAll())
                .build();
    }
}
