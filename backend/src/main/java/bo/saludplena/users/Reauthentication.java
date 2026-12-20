package bo.saludplena.users;

import bo.saludplena.shared.web.ApiException;
import org.springframework.stereotype.Service;

/** Pide otra vez la contraseña a quien ya tiene la sesión abierta, para las operaciones más sensibles. */
@Service
public class Reauthentication {

    private final AdminAuthService auth;
    private final RolePolicy policy;

    Reauthentication(AdminAuthService auth, RolePolicy policy) {
        this.auth = auth;
        this.policy = policy;
    }

    /** Sin contraseña, 403; con una equivocada, error en el campo {@code currentPassword}. */
    public void require(String password) {
        auth.requireReauthentication(policy.operator(), password);
    }

    /** Además, solo con el rol protegido: ningún otro rol sirve aunque tenga el permiso. */
    public void requireSystemAdministrator(String password) {
        User operator = policy.operator();
        if (!operator.role().isProtected()) {
            throw ApiException.forbidden("PROTECTED_ROLE", "Solo un administrador del sistema puede hacer esto.");
        }
        auth.requireReauthentication(operator, password);
    }
}
