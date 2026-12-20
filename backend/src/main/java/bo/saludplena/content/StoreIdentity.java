package bo.saludplena.content;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Nombre del sitio para otros módulos, sin exponer datos de contacto ni cargar el catálogo. */
@Service
public class StoreIdentity {
    private final SiteSettingsRepository settings;

    StoreIdentity(SiteSettingsRepository settings) {
        this.settings = settings;
    }

    @Transactional(readOnly = true)
    public String name() {
        // Los nombres anteriores a la validación también deben ser de una sola línea en el asunto.
        return settings.findById(SiteSettings.ID).orElseThrow().values().siteName()
                .replaceAll("[\\p{Cc}\\p{Zl}\\p{Zp}]+", " ").strip();
    }
}
