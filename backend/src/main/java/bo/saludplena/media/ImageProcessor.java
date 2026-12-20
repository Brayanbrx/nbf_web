package bo.saludplena.media;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import bo.saludplena.shared.web.ApiException;

/**
 * Trata imágenes con libvips en procesos aparte, con límite de tiempo, memoria y CPU, y de uno en uno.
 * Los argumentos se pasan como lista (sin shell) y ningún nombre de archivo viene del usuario.
 *
 * <p>El código de salida de {@code vipsthumbnail} no basta: con un JPEG cortado o sin memoria suficiente
 * devuelve éxito. Por eso se decodifican enteros tanto el original como cada variante.
 */
@Component
class ImageProcessor {

    record Source(Path file, String mimeType, String extension, int width, int height) {
    }

    record Derivative(ImageFormat format, int width, int height, Path file) {
    }

    private static final Logger log = LoggerFactory.getLogger(ImageProcessor.class);
    private static final long MAX_PIXELS = 40_000_000;
    private static final long PROCESS_SECONDS = 60;
    private static final long QUEUE_SECONDS = 30;
    private static final List<String> LIMITS = List.of("prlimit", "--as=1500000000", "--cpu=90", "--core=0");
    private static final String DECODE_STRICTLY = "[fail-on=truncated]";

    private final Semaphore turn = new Semaphore(1, true);

    /** Comprueba el contenido real del archivo, sin fiarse del nombre ni del tipo que declara el navegador. */
    Source inspect(Path file) {
        String extension = sniff(file);
        return exclusively(() -> {
            Map<String, String> header = header(file);
            int width = number(header, "width");
            int height = number(header, "height");
            if (width < 1 || height < 1) {
                throw new InvalidImageException("No pudimos leer la imagen. Prueba con otro archivo.");
            }
            // Antes de decodificar: un archivo pequeño puede declarar una imagen gigantesca.
            if ((long) width * height > MAX_PIXELS) {
                throw new InvalidImageException("La imagen supera los 40 megapíxeles.");
            }
            if (!decodes(file)) {
                throw new InvalidImageException("La imagen está dañada o incompleta. Vuelve a exportarla.");
            }
            boolean sideways = number(header, "orientation") >= 5;
            return new Source(file, "image/" + (extension.equals("jpg") ? "jpeg" : extension), extension,
                    sideways ? height : width, sideways ? width : height);
        });
    }

    /** Genera una variante sRGB, girada según su orientación y sin metadatos (EXIF, ubicación, perfil). */
    Derivative derive(Source source, int width, ImageFormat format, boolean lossless, Path directory) {
        return exclusively(() -> {
            Path target = directory.resolve(width + "." + format.extension());
            run(List.of("vipsthumbnail", source.file().toString(), "-s", width + "x>",
                    "--export-profile", "srgb", "-o", target + saveOptions(format, lossless)));
            if (!Files.exists(target) || !decodes(target)) {
                throw new IllegalStateException("libvips no generó la variante " + target.getFileName());
            }
            Map<String, String> header = header(target);
            return new Derivative(format, number(header, "width"), number(header, "height"), target);
        });
    }

    private static String saveOptions(ImageFormat format, boolean lossless) {
        return switch (format) {
            case AVIF -> "[Q=55,effort=4,keep=none]";
            case WEBP -> lossless ? "[lossless=true,keep=none]" : "[Q=82,keep=none]";
            case PNG -> "[compression=9,keep=none]";
        };
    }

    private static String sniff(Path file) {
        byte[] head = new byte[12];
        int read;
        try (InputStream in = Files.newInputStream(file)) {
            read = in.readNBytes(head, 0, head.length);
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
        if (read == head.length) {
            if ((head[0] & 0xff) == 0xff && (head[1] & 0xff) == 0xd8 && (head[2] & 0xff) == 0xff) {
                return "jpg";
            }
            if (matches(head, 0, "\u0089PNG\r\n\u001a\n")) {
                return "png";
            }
            if (matches(head, 0, "RIFF") && matches(head, 8, "WEBP")) {
                return "webp";
            }
        }
        throw new InvalidImageException("Sube una imagen JPG, PNG o WebP.");
    }

    private static boolean matches(byte[] head, int offset, String expected) {
        for (int i = 0; i < expected.length(); i++) {
            if ((head[offset + i] & 0xff) != expected.charAt(i)) {
                return false;
            }
        }
        return true;
    }

    private boolean decodes(Path file) {
        return execute(List.of("vips", "avg", file + DECODE_STRICTLY)).success();
    }

    private Map<String, String> header(Path file) {
        Result result = execute(List.of("vipsheader", "-a", file.toString()));
        if (!result.success()) {
            throw new InvalidImageException("No pudimos leer la imagen. Prueba con otro archivo.");
        }
        Map<String, String> fields = new HashMap<>();
        result.output().lines().forEach(line -> {
            int colon = line.indexOf(": ");
            if (colon > 0) {
                fields.putIfAbsent(line.substring(0, colon), line.substring(colon + 2).strip());
            }
        });
        return fields;
    }

    /** Los metadatos del archivo son ajenos: un valor raro cuenta como ausente. */
    private static int number(Map<String, String> header, String field) {
        String value = header.getOrDefault(field, "");
        return value.matches("[0-9]{1,6}") ? Integer.parseInt(value) : 0;
    }

    private void run(List<String> command) {
        Result result = execute(command);
        if (!result.success()) {
            throw new IllegalStateException("libvips terminó con error: " + result.output());
        }
    }

    private record Result(boolean success, String output) {
    }

    private static Result execute(List<String> command) {
        List<String> limited = new java.util.ArrayList<>(LIMITS);
        limited.addAll(command);
        Path output = null;
        try {
            output = Files.createTempFile("vips", ".log");
            ProcessBuilder builder = new ProcessBuilder(limited).redirectErrorStream(true)
                    .redirectOutput(output.toFile());
            Map<String, String> env = builder.environment();
            String path = env.get("PATH");
            // El proceso hijo no necesita (ni recibe) las variables del backend.
            env.clear();
            env.put("PATH", path);
            env.put("VIPS_BLOCK_UNTRUSTED", "1");
            env.put("VIPS_CONCURRENCY", "2");
            Process process = builder.start();
            if (!process.waitFor(PROCESS_SECONDS, TimeUnit.SECONDS)) {
                process.destroyForcibly().waitFor();
                log.warn("libvips superó {} s: {}", PROCESS_SECONDS, command.getFirst());
                return new Result(false, "tiempo agotado");
            }
            String text = Files.readString(output, java.nio.charset.StandardCharsets.ISO_8859_1);
            return new Result(process.exitValue() == 0, text);
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(ex);
        } finally {
            if (output != null) {
                output.toFile().delete();
            }
        }
    }

    private <T> T exclusively(java.util.function.Supplier<T> task) {
        try {
            if (!turn.tryAcquire(QUEUE_SECONDS, TimeUnit.SECONDS)) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "MEDIA_BUSY",
                        "Hay muchas imágenes en proceso. Intenta nuevamente en un momento.");
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(ex);
        }
        try {
            return task.get();
        } finally {
            turn.release();
        }
    }
}
