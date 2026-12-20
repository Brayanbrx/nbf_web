package bo.saludplena.media;

import com.fasterxml.jackson.annotation.JsonIgnore;
import java.time.Instant;
import java.util.UUID;

/** Archivo subido, tal como lo ve el panel. {@code image} es nulo en los archivos privados. */
public record MediaAsset(
        UUID id,
        MediaPurpose purpose,
        String originalName,
        int width,
        int height,
        long sizeBytes,
        Instant createdAt,
        MediaImage image,
        @JsonIgnore String storageKey) {
}
