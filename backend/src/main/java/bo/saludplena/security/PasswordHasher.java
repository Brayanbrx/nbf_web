package bo.saludplena.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Base64;
import java.util.Map;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Contraseñas con BCrypt (coste 12) sobre un SHA-384 previo.
 *
 * <p>BCrypt solo procesa 72 bytes y la política admite 128 caracteres. El pre-hash en Base64 ocupa 64
 * caracteres ASCII: nunca se trunca nada (ADR-0004). El prefijo {@code {bcrypt-sha384}} permite cambiar
 * de algoritmo más adelante sin invalidar las contraseñas existentes.
 */
@Component
public class PasswordHasher {

    private static final String ALGORITHM = "bcrypt-sha384";

    private final PasswordEncoder delegate =
            new DelegatingPasswordEncoder(ALGORITHM, Map.of(ALGORITHM, new PrehashedBcrypt()));

    /** Hash de un valor aleatorio: iguala el tiempo de respuesta cuando la cuenta no existe. */
    private final String dummyHash = delegate.encode(SecureTokens.newToken());

    public String hash(String password) {
        return delegate.encode(password);
    }

    public boolean matches(String password, String hash) {
        return delegate.matches(password, hash);
    }

    /** Gasta el mismo tiempo que una comprobación real. */
    public void simulateCheck(String password) {
        delegate.matches(password, dummyHash);
    }

    private static final class PrehashedBcrypt implements PasswordEncoder {

        private final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder(12);

        @Override
        public String encode(CharSequence rawPassword) {
            return bcrypt.encode(prehash(rawPassword));
        }

        @Override
        public boolean matches(CharSequence rawPassword, String encodedPassword) {
            return bcrypt.matches(prehash(rawPassword), encodedPassword);
        }

        private static String prehash(CharSequence password) {
            try {
                byte[] digest = MessageDigest.getInstance("SHA-384")
                        .digest(password.toString().getBytes(StandardCharsets.UTF_8));
                return Base64.getEncoder().encodeToString(digest);
            } catch (NoSuchAlgorithmException ex) {
                throw new IllegalStateException(ex);
            }
        }
    }
}
