package bo.saludplena.users;

import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.security.NewPassword;
import bo.saludplena.security.PrincipalType;
import bo.saludplena.security.SessionManager;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Acceso del personal")
class AdminAuthController {

    record LoginRequest(@NotBlank @Size(max = 254) String username, @NotBlank @Size(max = 128) String password) {
    }

    record ChangePasswordRequest(@NotBlank @Size(max = 128) String currentPassword, @NewPassword String newPassword) {
    }

    private final AdminAuthService auth;
    private final SessionManager sessions;

    AdminAuthController(AdminAuthService auth, SessionManager sessions) {
        this.auth = auth;
        this.sessions = sessions;
    }

    @GetMapping("/csrf")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Entregar la cookie XSRF-TOKEN")
    void csrf(@Parameter(hidden = true) CsrfToken token) {
        // Leer el valor diferido hace que se escriba la cookie.
        token.getToken();
    }

    @PostMapping("/login")
    @Operation(summary = "Iniciar sesión con usuario o correo")
    AdminAuthService.Profile login(@Valid @RequestBody LoginRequest body,
            HttpServletRequest request, HttpServletResponse response) {
        AdminAuthService.AuthenticatedUser user =
                auth.login(body.username(), body.password(), request.getRemoteAddr());
        sessions.open(request, response, PrincipalType.ADMIN, user.id(), user.authVersion());
        return auth.profile(user.id());
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Cerrar la sesión")
    void logout(HttpServletRequest request, HttpServletResponse response) {
        sessions.close(request, response);
    }

    @GetMapping("/me")
    @Operation(summary = "Usuario actual, rol y permisos efectivos")
    AdminAuthService.Profile me() {
        return auth.profile(CurrentPrincipal.requireId(PrincipalType.ADMIN));
    }

    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Cambiar la contraseña propia y cerrar las demás sesiones")
    void changePassword(@Valid @RequestBody ChangePasswordRequest body,
            HttpServletRequest request, HttpServletResponse response) {
        AdminAuthService.AuthenticatedUser user = auth.changePassword(body.currentPassword(), body.newPassword());
        sessions.open(request, response, PrincipalType.ADMIN, user.id(), user.authVersion());
    }
}
