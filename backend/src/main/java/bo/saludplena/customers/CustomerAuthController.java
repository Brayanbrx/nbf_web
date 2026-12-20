package bo.saludplena.customers;

import bo.saludplena.security.NewPassword;
import bo.saludplena.security.PrincipalType;
import bo.saludplena.security.SessionManager;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/customer/auth")
@Tag(name = "Acceso de clientes")
class CustomerAuthController {

    private static final Logger log = LoggerFactory.getLogger(CustomerAuthController.class);

    record RegisterRequest(
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Email(message = "Escribe un correo válido.") @Size(max = 254) String email,
            @NewPassword String password) {
    }

    record LoginRequest(@NotBlank @Size(max = 254) String email, @NotBlank @Size(max = 128) String password) {
    }

    record EmailRequest(@NotBlank @Email(message = "Escribe un correo válido.") @Size(max = 254) String email) {
    }

    record TokenRequest(@NotBlank @Size(max = 100) String token) {
    }

    record ResetPasswordRequest(@NotBlank @Size(max = 100) String token, @NewPassword String newPassword) {
    }

    private final CustomerAuthService auth;
    private final SessionManager sessions;

    CustomerAuthController(CustomerAuthService auth, SessionManager sessions) {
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

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Crear una cuenta voluntaria; la respuesta no revela si el correo ya existe")
    void register(@Valid @RequestBody RegisterRequest body, HttpServletRequest request) {
        try {
            auth.register(body.name(), body.email(), body.password(), request.getRemoteAddr());
        } catch (DataIntegrityViolationException ex) {
            // Dos registros simultáneos del mismo correo: el primero ya envió el enlace.
            log.info("Registro simultáneo del mismo correo");
        }
    }

    @PostMapping("/verify-email")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Confirmar el correo con el token recibido")
    void verifyEmail(@Valid @RequestBody TokenRequest body, HttpServletRequest request) {
        auth.verifyEmail(body.token(), request.getRemoteAddr());
    }

    @PostMapping("/resend-verification")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Pedir otro enlace de confirmación")
    void resendVerification(@Valid @RequestBody EmailRequest body, HttpServletRequest request) {
        auth.resendVerification(body.email(), request.getRemoteAddr());
    }

    @PostMapping("/login")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Iniciar sesión de cliente")
    void login(@Valid @RequestBody LoginRequest body, HttpServletRequest request, HttpServletResponse response) {
        CustomerAuthService.AuthenticatedCustomer customer =
                auth.login(body.email(), body.password(), request.getRemoteAddr());
        sessions.open(request, response, PrincipalType.CUSTOMER, customer.id(), customer.authVersion());
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Cerrar la sesión de cliente")
    void logout(HttpServletRequest request, HttpServletResponse response) {
        sessions.close(request, response);
    }

    @PostMapping("/forgot-password")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Pedir un enlace para restablecer la contraseña")
    void forgotPassword(@Valid @RequestBody EmailRequest body, HttpServletRequest request) {
        auth.forgotPassword(body.email(), request.getRemoteAddr());
    }

    @PostMapping("/reset-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Fijar una contraseña nueva con el token recibido; cierra todas las sesiones")
    void resetPassword(@Valid @RequestBody ResetPasswordRequest body, HttpServletRequest request) {
        auth.resetPassword(body.token(), body.newPassword(), request.getRemoteAddr());
    }
}
