package bo.saludplena.imports;

import bo.saludplena.media.MediaService;
import bo.saludplena.shared.web.ApiException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * ZIP de fotos en espera de confirmación. Los nombres que trae solo se comparan con códigos: nunca se usan
 * como ruta, y nada se extrae fuera de un archivo temporal.
 */
@Component
class PhotoArchive {

    static final int MAX_BYTES = 50 * 1024 * 1024;
    static final int MAX_FILES = 200;
    /** Las fotos ya vienen comprimidas: si crece mucho más que esto, no son fotos. */
    private static final long MAX_UNPACKED = 100L * 1024 * 1024;
    private static final Duration LEFTOVER_AGE = Duration.ofDays(8);
    private static final Set<String> IMAGES = Set.of("jpg", "jpeg", "png", "webp");

    private final Path directory;

    PhotoArchive(@Value("${saludplena.media.root}") Path mediaRoot) {
        // Fuera de public/ (que sirve el gateway) y de private/ (que entra en los respaldos).
        this.directory = mediaRoot.resolve("imports");
    }

    /** Comprueba el archivo completo antes de guardarlo. */
    List<String> store(UUID id, MultipartFile file) {
        if (file.isEmpty() || file.getSize() > MAX_BYTES) {
            throw invalid("Elige un archivo .zip de hasta 50 MB.");
        }
        Path partial = directory.resolve(id + ".part");
        try {
            Files.createDirectories(directory);
            try (InputStream in = file.getInputStream()) {
                Files.copy(in, partial);
            }
            List<String> names = inspect(partial);
            Files.move(partial, path(id), StandardCopyOption.ATOMIC_MOVE);
            return names;
        } catch (IOException | IllegalArgumentException ex) {
            throw invalid("No se pudo leer el ZIP. Vuelve a crearlo, sin contraseña.");
        } finally {
            delete(partial);
        }
    }

    private static List<String> inspect(Path file) throws IOException {
        List<String> names = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        long total = 0;
        byte[] buffer = new byte[8192];
        try (ZipFile zip = new ZipFile(file.toFile())) {
            for (var entries = zip.entries(); entries.hasMoreElements();) {
                ZipEntry entry = entries.nextElement();
                String name = entry.getName();
                if (entry.isDirectory() || isSystemFile(name)) {
                    continue;
                }
                if (name.contains("..") || name.startsWith("/") || name.contains("\\") || name.contains(":")
                        || name.indexOf('\0') >= 0 || name.length() > 300 || !seen.add(name)) {
                    throw invalid("El ZIP tiene nombres de archivo no admitidos.");
                }
                if (names.size() == MAX_FILES) {
                    throw invalid("El ZIP admite hasta %d fotos. Divídelo en varios.".formatted(MAX_FILES));
                }
                // El tamaño que declara el ZIP puede ser falso: se mide lo que sale de verdad.
                try (InputStream in = zip.getInputStream(entry)) {
                    long size = 0;
                    for (int n; (n = in.read(buffer)) != -1;) {
                        size += n;
                        total += n;
                        if (size > MediaService.MAX_BYTES) {
                            throw invalid("«%s» supera los 15 MB.".formatted(baseName(name)));
                        }
                        if (total > MAX_UNPACKED) {
                            throw invalid("El ZIP ocupa demasiado al descomprimirse.");
                        }
                    }
                }
                names.add(name);
            }
        }
        if (names.isEmpty()) {
            throw invalid("El ZIP no tiene fotos.");
        }
        return names;
    }

    /** Copia una foto a un archivo temporal, que borra quien llama. */
    Path extract(UUID id, String name) {
        Path temporary = null;
        try (ZipFile zip = new ZipFile(path(id).toFile())) {
            ZipEntry entry = zip.getEntry(name);
            if (entry == null) {
                throw new NoSuchFileException(name);
            }
            temporary = Files.createTempFile("photo", ".img");
            try (InputStream in = zip.getInputStream(entry); OutputStream out = Files.newOutputStream(temporary)) {
                in.transferTo(out);
            }
            return temporary;
        } catch (IOException ex) {
            delete(temporary);
            throw new UncheckedIOException(ex);
        }
    }

    void delete(UUID id) {
        delete(path(id));
    }

    /** Lo que quedó de importaciones vencidas o interrumpidas. */
    void deleteLeftovers() {
        if (!Files.isDirectory(directory)) {
            return;
        }
        try (Stream<Path> files = Files.list(directory)) {
            Instant limit = Instant.now().minus(LEFTOVER_AGE);
            for (Path file : files.toList()) {
                if (Files.getLastModifiedTime(file).toInstant().isBefore(limit)) {
                    Files.deleteIfExists(file);
                }
            }
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    static String baseName(String name) {
        return name.substring(name.lastIndexOf('/') + 1);
    }

    static boolean isImage(String name) {
        return IMAGES.contains(name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT));
    }

    /** Los que añaden macOS y Windows al comprimir una carpeta. */
    private static boolean isSystemFile(String name) {
        String base = baseName(name);
        return name.startsWith("__MACOSX/") || base.startsWith(".") || base.equalsIgnoreCase("Thumbs.db")
                || base.equalsIgnoreCase("desktop.ini");
    }

    private Path path(UUID id) {
        return directory.resolve(id + ".zip");
    }

    private static void delete(Path file) {
        try {
            if (file != null) {
                Files.deleteIfExists(file);
            }
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    private static ApiException invalid(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_ZIP", message);
    }
}
