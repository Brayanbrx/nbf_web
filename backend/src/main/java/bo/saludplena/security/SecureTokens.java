package bo.saludplena.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

/** Tokens aleatorios de un solo uso y contraseñas temporales. */
public final class SecureTokens {

    private static final SecureRandom RANDOM = new SecureRandom();
    /** Sin caracteres que se confunden al dictarlos o copiarlos (0/O, 1/l/I). */
    private static final String READABLE = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

    private SecureTokens() {
    }

    /** 256 bits en Base64 URL. Solo se entrega al destinatario; en la base se guarda {@link #sha256}. */
    public static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    /** Contraseña temporal legible: 16 caracteres aleatorios (~92 bits) en grupos de cuatro. */
    public static String newTemporaryPassword() {
        StringBuilder password = new StringBuilder(19);
        for (int i = 0; i < 16; i++) {
            if (i > 0 && i % 4 == 0) {
                password.append('-');
            }
            password.append(READABLE.charAt(RANDOM.nextInt(READABLE.length())));
        }
        return password.toString();
    }

    /** Código corto en mayúsculas para dictar o buscar. No es secreto. */
    public static String newReadableCode(int length) {
        StringBuilder code = new StringBuilder(length);
        while (code.length() < length) {
            char next = READABLE.charAt(RANDOM.nextInt(READABLE.length()));
            if (!Character.isLowerCase(next)) {
                code.append(next);
            }
        }
        return code.toString();
    }

    public static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
