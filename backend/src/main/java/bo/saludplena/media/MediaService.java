package bo.saludplena.media;

import bo.saludplena.audit.AuditService;
import bo.saludplena.media.ImageProcessor.Derivative;
import bo.saludplena.media.MediaRepository.NewAsset;
import bo.saludplena.security.CurrentPrincipal;
import bo.saludplena.shared.web.ApiException;
import bo.saludplena.shared.web.PageResponse;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.FileSystemUtils;

/** Subida, consulta y borrado de imágenes. Otros módulos guardan solo el ID. */
@Service
public class MediaService {

    public record Original(String mimeType, byte[] content) {
    }

    private static final Logger log = LoggerFactory.getLogger(MediaService.class);
    public static final int MAX_BYTES = 15 * 1024 * 1024;
    /** Margen para no confundir una subida en curso con un resto. */
    private static final Duration ORPHAN_AGE = Duration.ofHours(24);

    private final MediaRepository repository;
    private final StorageProvider storage;
    private final ImageProcessor processor;
    private final AuditService audit;
    private final TransactionTemplate transaction;

    MediaService(MediaRepository repository, StorageProvider storage, ImageProcessor processor, AuditService audit,
            TransactionTemplate transaction) {
        this.repository = repository;
        this.storage = storage;
        this.processor = processor;
        this.audit = audit;
        this.transaction = transaction;
    }

    /** Imágenes públicas por ID, en una sola consulta. Los ID privados o inexistentes no aparecen. */
    @Transactional(readOnly = true)
    public Map<UUID, MediaAsset> find(Collection<UUID> ids) {
        return repository.findAll(ids.stream().filter(Objects::nonNull).distinct().toList()).stream()
                .filter(asset -> asset.image() != null)
                .collect(Collectors.toMap(MediaAsset::id, Function.identity()));
    }

    /** Comprueba que la imagen existe y se subió para ese uso; {@code null} significa «sin imagen». */
    @Transactional(readOnly = true)
    public void requirePurpose(UUID id, MediaPurpose purpose, String field) {
        if (id != null && repository.findAll(List.of(id)).stream().noneMatch(a -> a.purpose() == purpose)) {
            throw ApiException.invalidField(field, "La imagen elegida no existe o es para otro uso.");
        }
    }

    /**
     * El archivo guardado, para lo que no tiene versión pública. Quien llama decide si la persona puede
     * verlo.
     */
    @Transactional(readOnly = true)
    public Original original(UUID id, MediaPurpose purpose) {
        MediaRepository.Stored stored = repository.findStored(id, purpose).orElseThrow(ApiException::notFound);
        return new Original(stored.mimeType(), storage.readOriginal(stored.storageKey()));
    }

    @Transactional(readOnly = true)
    PageResponse<MediaAsset> page(MediaPurpose purpose, int page, int size) {
        int safePage = PageResponse.clampPage(page);
        int safeSize = PageResponse.clampSize(size);
        return new PageResponse<>(repository.page(purpose, safePage, safeSize), safePage, safeSize,
                repository.count(purpose));
    }

    /**
     * Valida el archivo y genera todas sus variantes antes de registrar nada: la base nunca apunta a una
     * imagen que no existe. Subir otra vez el mismo archivo devuelve la imagen que ya había.
     */
    public MediaAsset upload(MediaPurpose purpose, String originalName, Path file) {
        if (purpose == MediaPurpose.QR && !CurrentPrincipal.permissions().contains("settings.qr.update")) {
            throw ApiException.forbidden("FORBIDDEN", "No tienes permiso para subir un código QR.");
        }
        String checksum = checksum(file);
        return repository.findByChecksum(checksum, purpose)
                .orElseGet(() -> process(purpose, originalName, file, checksum));
    }

    private MediaAsset process(MediaPurpose purpose, String originalName, Path file, String checksum) {
        ImageProcessor.Source source;
        try {
            source = processor.inspect(file);
            requireSize(purpose, source);
        } catch (InvalidImageException ex) {
            throw ApiException.invalidField("file", ex.getMessage());
        }
        String key = UUID.randomUUID().toString().replace("-", "");
        Path work = null;
        boolean registered = false;
        try {
            work = Files.createTempDirectory("media");
            List<Derivative> variants = new ArrayList<>();
            for (int width : purpose.variantWidths(source.width(), source.height())) {
                for (ImageFormat format : purpose.formats()) {
                    variants.add(processor.derive(source, width, format, purpose.lossless(), work));
                }
            }
            String mimeType = source.mimeType();
            String extension = source.extension();
            Path original = file;
            if (purpose.isPrivate()) {
                // Lo recibirá otra persona tal cual: los mismos píxeles, sin cámara ni ubicación.
                original = processor.derive(source, source.width(), ImageFormat.PNG, true, work).file();
                mimeType = ImageFormat.PNG.mimeType();
                extension = ImageFormat.PNG.extension();
            }
            NewAsset asset = new NewAsset(UUID.randomUUID(), key, purpose, cleanName(originalName),
                    mimeType, source.width(), source.height(), Files.size(original), checksum);
            storage.storeOriginal(key, extension, original);
            List<String> keys = variants.stream()
                    .map(v -> storage.storeVariant(key, v.file().getFileName().toString(), v.file())).toList();
            transaction.executeWithoutResult(status -> register(asset, variants, keys));
            registered = true;
        } catch (DuplicateKeyException ex) {
            log.info("Subida simultánea del mismo archivo; se conserva la primera");
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        } finally {
            deleteQuietly(work);
            if (!registered) {
                storage.delete(key);
            }
        }
        return repository.findByChecksum(checksum, purpose).orElseThrow(ApiException::notFound);
    }

    private void register(NewAsset asset, List<Derivative> variants, List<String> keys) {
        repository.insert(asset);
        for (int i = 0; i < variants.size(); i++) {
            Derivative variant = variants.get(i);
            repository.insertVariant(asset.id(), variant, keys.get(i), variant.file().toFile().length());
        }
        audit.record("media.uploaded", "media", asset.id(),
                Map.of("purpose", asset.purpose().name(), "width", asset.width(), "height", asset.height()));
    }

    /** Primero la base (que impide borrar una imagen en uso) y, solo si se confirma, los archivos. */
    void delete(UUID id) {
        MediaAsset asset = repository.findAll(List.of(id)).stream().findFirst().orElseThrow(ApiException::notFound);
        if (asset.purpose() == MediaPurpose.QR
                && !CurrentPrincipal.permissions().contains("settings.qr.update")) {
            throw ApiException.forbidden("FORBIDDEN", "No tienes permiso para eliminar un código QR.");
        }
        try {
            transaction.executeWithoutResult(status -> {
                repository.delete(id);
                audit.record("media.deleted", "media", id, Map.of("purpose", asset.purpose().name()));
            });
        } catch (DataIntegrityViolationException ex) {
            throw ApiException.conflict("MEDIA_IN_USE", "La imagen se está usando. Quítala primero de donde aparece.");
        }
        storage.delete(asset.storageKey());
    }

    /** Restos de una subida o un borrado interrumpidos: archivos sin registro en la base. */
    @Scheduled(fixedDelay = 24 * 60 * 60 * 1000L, initialDelay = 30 * 60 * 1000L)
    void deleteOrphans() {
        int deleted = 0;
        for (String key : storage.keysStoredBefore(Instant.now().minus(ORPHAN_AGE))) {
            if (!repository.existsByStorageKey(key)) {
                storage.delete(key);
                deleted++;
            }
        }
        if (deleted > 0) {
            log.info("{} imágenes sin registro eliminadas", deleted);
        }
    }

    private static void requireSize(MediaPurpose purpose, ImageProcessor.Source source) {
        if (source.width() < purpose.minWidth() || source.height() < purpose.minHeight()) {
            throw new InvalidImageException("La imagen mide %d × %d px. El mínimo es %d × %d px.".formatted(
                    source.width(), source.height(), purpose.minWidth(), purpose.minHeight()));
        }
        if (purpose.requiresSquare()
                && Math.abs(source.width() - source.height()) * 50 > Math.max(source.width(), source.height())) {
            throw new InvalidImageException("La imagen debe ser cuadrada.");
        }
    }

    /** Solo para reconocerla en el panel; nunca se usa como ruta. */
    private static String cleanName(String name) {
        String base = name == null ? "" : name.replaceAll("^.*[/\\\\]", "").replaceAll("\\p{Cntrl}", "").strip();
        if (base.isEmpty()) {
            return "imagen";
        }
        return base.length() > 150 ? base.substring(0, 150) : base;
    }

    private static String checksum(Path file) {
        try (InputStream in = Files.newInputStream(file)) {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            new DigestInputStream(in, digest).transferTo(java.io.OutputStream.nullOutputStream());
            return HexFormat.of().formatHex(digest.digest());
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static void deleteQuietly(Path directory) {
        if (directory != null) {
            FileSystemUtils.deleteRecursively(directory.toFile());
        }
    }
}
