package bo.saludplena.shared;

import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Enlace a un video de YouTube. Solo se guarda su forma canónica, armada con el identificador: lo demás que
 * traiga el enlace (lista, minuto, rastreo) se descarta y nunca llega a la tienda.
 */
public final class YoutubeLink {

    private static final Pattern LINK = Pattern.compile(
            "(?:https?://)?(?:(?:www\\.|m\\.)?youtube(?:-nocookie)?\\.com/"
                    + "(?:watch\\?(?:[^#\\s]*&)?v=|(shorts/)|embed/|live/)|youtu\\.be/)"
                    + "([A-Za-z0-9_-]{11})(?:[?&#/]\\S*)?");

    private YoutubeLink() {
    }

    public static Optional<String> canonical(String link) {
        Matcher match = LINK.matcher(link.strip());
        if (!match.matches()) {
            return Optional.empty();
        }
        return Optional.of("https://www.youtube.com/" + (match.group(1) == null ? "watch?v=" : "shorts/")
                + match.group(2));
    }
}
