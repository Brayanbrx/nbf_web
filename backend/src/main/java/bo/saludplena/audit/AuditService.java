package bo.saludplena.audit;

import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.security.PrincipalType;
import bo.saludplena.security.SessionPrincipal;
import bo.saludplena.shared.web.PageResponse;
import bo.saludplena.shared.web.RequestIdFilter;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Registro de operaciones sensibles. Se escribe en la MISMA transacción que el cambio: si uno falla,
 * no queda ninguno. {@code changes} nunca lleva contraseñas, tokens ni datos personales de clientes.
 */
@Service
public class AuditService {

    private final AuditRepository repository;

    AuditService(AuditRepository repository) {
        this.repository = repository;
    }

    /** Registra la operación a nombre de la identidad de la petición en curso. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void record(String action, String resourceType, Object resourceId, Map<String, ?> changes) {
        Optional<SessionPrincipal> actor = CurrentPrincipal.get();
        repository.insert(actor.map(a -> a.type().name()).orElse("GUEST"),
                actor.map(SessionPrincipal::id).orElse(null),
                actor.map(SessionPrincipal::label).orElse(null),
                action, resourceType, String.valueOf(resourceId), changes, RequestIdFilter.currentRequestId());
    }

    /** Para operaciones en las que la identidad aún no está en la petición (p. ej. iniciar sesión). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordAs(PrincipalType type, UUID actorId, String label,
            String action, String resourceType, Object resourceId, Map<String, ?> changes) {
        repository.insert(type.name(), actorId, label,
                action, resourceType, String.valueOf(resourceId), changes, RequestIdFilter.currentRequestId());
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordSystem(String action, String resourceType, Object resourceId, Map<String, ?> changes) {
        repository.insert("SYSTEM", null, null,
                action, resourceType, String.valueOf(resourceId), changes, null);
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditEntry> search(String action, String resourceType, int page, int size) {
        int safePage = PageResponse.clampPage(page);
        int safeSize = PageResponse.clampSize(size);
        return new PageResponse<>(repository.find(action, resourceType, safePage, safeSize),
                safePage, safeSize, repository.count(action, resourceType));
    }
}
