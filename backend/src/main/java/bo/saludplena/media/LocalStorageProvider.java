package bo.saludplena.media;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.TreeSet;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Volumen local: {@code public/<clave>/<ancho>.<formato>} y {@code private/<clave>/original.<ext>}.
 * El gateway solo monta {@code public/}. Las claves son aleatorias y los nombres los pone el servidor.
 */
@Component
class LocalStorageProvider implements StorageProvider {

    private static final Pattern KEY = Pattern.compile("[0-9a-f]{32}");
    private static final Pattern FILE_NAME = Pattern.compile("[0-9a-z]{1,20}\\.[a-z]{3,4}");

    private final Path publicRoot;
    private final Path privateRoot;

    LocalStorageProvider(@Value("${saludplena.media.root}") Path root) {
        this.publicRoot = root.resolve("public");
        this.privateRoot = root.resolve("private");
    }

    @Override
    public void storeOriginal(String assetKey, String extension, Path source) {
        move(source, directory(privateRoot, assetKey), "original." + extension);
    }

    @Override
    public byte[] readOriginal(String assetKey) {
        try (Stream<Path> files = Files.list(directory(privateRoot, assetKey))) {
            Path original = files.filter(file -> file.getFileName().toString().matches("original\\.[a-z]{3,4}"))
                    .findFirst().orElseThrow(() -> new NoSuchFileException(assetKey));
            return Files.readAllBytes(original);
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    @Override
    public String storeVariant(String assetKey, String fileName, Path source) {
        move(source, directory(publicRoot, assetKey), fileName);
        return assetKey + "/" + fileName;
    }

    @Override
    public void delete(String assetKey) {
        deleteTree(directory(publicRoot, assetKey));
        deleteTree(directory(privateRoot, assetKey));
    }

    @Override
    public String publicUrl(String variantKey) {
        return "/media/" + variantKey;
    }

    @Override
    public List<String> keysStoredBefore(Instant limit) {
        TreeSet<String> keys = new TreeSet<>();
        for (Path root : List.of(publicRoot, privateRoot)) {
            if (!Files.isDirectory(root)) {
                continue;
            }
            try (Stream<Path> entries = Files.list(root)) {
                for (Path entry : entries.toList()) {
                    String name = entry.getFileName().toString();
                    if (KEY.matcher(name).matches()
                            && Files.getLastModifiedTime(entry).toInstant().isBefore(limit)) {
                        keys.add(name);
                    }
                }
            } catch (NoSuchFileException ignored) {
                // Borrado por otra petición mientras se recorría.
            } catch (IOException ex) {
                throw new UncheckedIOException(ex);
            }
        }
        return new ArrayList<>(keys);
    }

    private static Path directory(Path root, String assetKey) {
        if (!KEY.matcher(assetKey).matches()) {
            throw new IllegalArgumentException("Clave de almacenamiento no válida");
        }
        return root.resolve(assetKey);
    }

    /** Copia con nombre temporal y renombra: nunca queda a la vista un archivo a medias. */
    private static void move(Path source, Path directory, String fileName) {
        if (!FILE_NAME.matcher(fileName).matches()) {
            throw new IllegalArgumentException("Nombre de archivo no válido");
        }
        try {
            Files.createDirectories(directory);
            Path partial = directory.resolve(fileName + ".part");
            Files.copy(source, partial, StandardCopyOption.REPLACE_EXISTING);
            Files.move(partial, directory.resolve(fileName), StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }

    private static void deleteTree(Path directory) {
        if (!Files.exists(directory)) {
            return;
        }
        try (Stream<Path> paths = Files.walk(directory)) {
            for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) {
                Files.deleteIfExists(path);
            }
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }
}
