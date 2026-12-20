package bo.saludplena.media;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import bo.saludplena.support.ApiIntegrationTest;
import bo.saludplena.support.TestImages;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;

/** F3.02: validación, variantes, privacidad y borrado de imágenes, con libvips real. */
class MediaIT extends ApiIntegrationTest {

    @Value("${saludplena.media.root}")
    Path root;
    @Autowired
    MediaService media;

    private ApiClient panel;

    @BeforeEach
    void logIn() {
        panel = loggedInAdmin(createAdmin());
    }

    @Test
    void productImagesBecomeAvifAndWebpInEveryWidth() throws IOException {
        Result result = panel.upload("PRODUCT", "frasco.jpg", TestImages.jpeg(1600, 1600)).expect(201);
        assertThat(result.<List<Integer>>json("$.image.sources[?(@.type=='image/avif')].width"))
                .containsExactly(320, 640, 960, 1280);
        assertThat(result.<List<Integer>>json("$.image.sources[?(@.type=='image/webp')].width"))
                .containsExactly(320, 640, 960, 1280);
        assertThat(result.body()).doesNotContain("storageKey", "private");

        for (String url : result.<List<String>>json("$.image.sources[*].url")) {
            assertThat(url).matches("/media/[0-9a-f]{32}/[0-9]+\\.(avif|webp)");
            assertThat(publicFile(url)).isNotEmptyFile();
        }
        try (Stream<Path> originals = Files.list(root.resolve("private").resolve(key(result)))) {
            assertThat(originals.map(p -> p.getFileName().toString())).containsExactly("original.jpg");
        }
    }

    @Test
    void exifIsRemovedAndOrientationApplied() throws IOException {
        byte[] file = TestImages.sidewaysJpegWithExif(1200, 900);
        assertThat(new String(file, StandardCharsets.ISO_8859_1)).contains(TestImages.EXIF_MARKER);

        Result result = panel.upload("PRODUCT", "foto.jpg", file).expect(201);
        assertThat(result.<Integer>json("$.width")).isEqualTo(900);
        assertThat(result.<Integer>json("$.height")).isEqualTo(1200);
        assertThat(result.<Integer>json("$.image.width")).isEqualTo(900);
        assertThat(result.<Integer>json("$.image.height")).isEqualTo(1200);
        for (String url : result.<List<String>>json("$.image.sources[*].url")) {
            assertThat(new String(Files.readAllBytes(publicFile(url)), StandardCharsets.ISO_8859_1))
                    .doesNotContain(TestImages.EXIF_MARKER, "Exif");
        }
    }

    @Test
    void logosKeepTransparencyInLosslessFormats() {
        Result result = panel.upload("LOGO", "logo.png", TestImages.png(500, 200)).expect(201);
        assertThat(result.<List<String>>json("$.image.sources[*].type")).containsOnly("image/webp", "image/png");
        assertThat(result.<List<Integer>>json("$.image.sources[?(@.type=='image/png')].width"))
                .containsExactly(160, 320, 500);
    }

    @Test
    void rejectsFilesThatAreNotUsableImages() {
        byte[] jpeg = TestImages.jpeg(1000, 1000);
        byte[] png = TestImages.png(1000, 1000);
        assertRejected("texto.jpg", "esto no es una imagen".getBytes(StandardCharsets.UTF_8), "JPG, PNG o WebP");
        assertRejected("dibujo.png", "<svg xmlns=\"http://www.w3.org/2000/svg\" onload=\"alert(1)\"/>"
                .getBytes(StandardCharsets.UTF_8), "JPG, PNG o WebP");
        assertRejected("animacion.gif", "GIF89a0000000000".getBytes(StandardCharsets.UTF_8), "JPG, PNG o WebP");
        assertRejected("cortada.jpg", Arrays.copyOf(jpeg, jpeg.length / 2), "dañada");
        assertRejected("cortada.png", Arrays.copyOf(png, png.length / 2), "dañada");
        assertRejected("cabecera.png", Arrays.copyOf(png, 20), "No pudimos leer");
        assertRejected("bomba.png", TestImages.hugeBlankPng(8000, 6000), "40 megapíxeles");
        assertRejected("pequeña.jpg", TestImages.jpeg(599, 800), "599 × 800");
        assertRejected("vacia.jpg", new byte[0], "vacío");
    }

    private void assertRejected(String name, byte[] content, String message) {
        long before = count();
        Result result = panel.upload("PRODUCT", name, content).expect(400, "VALIDATION_ERROR");
        assertThat(result.<String>json("$.fieldErrors[0].field")).isEqualTo("file");
        assertThat(result.<String>json("$.fieldErrors[0].message")).as(name).contains(message);
        assertThat(count()).isEqualTo(before);
    }

    @Test
    void faviconsMustBeSquare() {
        panel.upload("FAVICON", "icono.png", TestImages.png(200, 100)).expect(400, "VALIDATION_ERROR");
        panel.upload("FAVICON", "icono.png", TestImages.png(200, 200)).expect(201);
    }

    @Test
    void theNameOfTheFileIsNeverAPath() throws IOException {
        Result result = panel.upload("PRODUCT", "../../../public/malo.jpg", TestImages.jpeg(700, 700)).expect(201);
        assertThat(result.<String>json("$.originalName")).isEqualTo("malo.jpg");
        try (Stream<Path> files = Files.walk(root)) {
            assertThat(files.map(Path::toString)).noneMatch(p -> p.contains("malo"));
        }
    }

    @Test
    void theSameFileIsStoredOnce() {
        byte[] file = TestImages.jpeg(800, 800);
        String first = panel.upload("PRODUCT", "a.jpg", file).expect(201).json("$.id");
        String second = panel.upload("PRODUCT", "b.jpg", file).expect(201).json("$.id");
        assertThat(second).isEqualTo(first);
    }

    @Test
    void qrCodesStayPrivateAndNeedTheirOwnPermission() {
        byte[] qr = TestImages.sidewaysJpegWithExif(600, 600);
        loggedInAdmin(createUserWith("media.upload", "media.read")).upload("QR", "qr.png", qr)
                .expect(403, "FORBIDDEN");

        Result result = panel.upload("QR", "qr.jpg", qr).expect(201);
        assertThat(result.<Object>json("$.image")).isNull();
        String key = key(result);
        // Lo recibirá el cliente: PNG sin pérdida y sin los metadatos de la foto.
        assertThat(root.resolve("private").resolve(key).resolve("original.png")).content(StandardCharsets.ISO_8859_1)
                .contains("PNG").doesNotContain(TestImages.EXIF_MARKER);
        assertThat(root.resolve("public").resolve(key)).doesNotExist();
    }

    @Test
    void imagesInUseCannotBeDeleted() {
        Result logo = panel.upload("LOGO", "logo.png", TestImages.png(400, 200)).expect(201);
        String path = "/api/v1/admin/media/" + logo.<String>json("$.id");
        UUID brand = UUID.randomUUID();
        jdbc.sql("""
                INSERT INTO brands (id, name, slug, logo_asset_id, sort_order, price_currency, exchange_rate)
                VALUES (?, ?, ?, ?, 1, 'BOB', 1)
                """).params(brand, "Marca " + brand, "marca-" + brand, UUID.fromString(logo.json("$.id"))).update();
        String key = key(logo);
        try {
            panel.delete(path).expect(409, "MEDIA_IN_USE");
            assertThat(root.resolve("public").resolve(key)).isDirectory();
        } finally {
            jdbc.sql("DELETE FROM brands WHERE id = ?").param(brand).update();
        }
        panel.delete(path).expect(204);
        assertThat(root.resolve("public").resolve(key)).doesNotExist();
        assertThat(root.resolve("private").resolve(key)).doesNotExist();
        panel.delete(path).expect(404);
    }

    @Test
    void theCleanupOnlyDeletesOldFilesWithoutARecord() throws IOException {
        Result kept = panel.upload("PRODUCT", "a.jpg", TestImages.jpeg(700, 700)).expect(201);
        Path registered = root.resolve("public").resolve(key(kept));
        Path orphan = Files.createDirectories(root.resolve("public").resolve("0".repeat(32)));
        Path uploading = Files.createDirectories(root.resolve("public").resolve("1".repeat(32)));
        Files.writeString(orphan.resolve("640.webp"), "x");
        FileTime old = FileTime.from(Instant.now().minus(Duration.ofDays(2)));
        Files.setLastModifiedTime(orphan, old);
        Files.setLastModifiedTime(registered, old);

        media.deleteOrphans();

        assertThat(orphan).doesNotExist();
        assertThat(uploading).exists();
        assertThat(registered).isNotEmptyDirectory();
        Files.delete(uploading);
    }

    @Test
    void uploadsAreListedByPurposeAndAudited() {
        String id = panel.upload("FAVICON", "icono.png", TestImages.png(128, 128)).expect(201).json("$.id");
        Result page = panel.get("/api/v1/admin/media?purpose=FAVICON&size=100").expect(200);
        assertThat(page.<List<String>>json("$.items[*].id")).contains(id);
        assertThat(page.<List<String>>json("$.items[*].purpose")).containsOnly("FAVICON");
        assertThat(jdbc.sql("SELECT count(*) FROM audit_logs WHERE action = 'media.uploaded' AND resource_id = ?")
                .param(id).query(Long.class).single()).isEqualTo(1);
    }

    private long count() {
        return jdbc.sql("SELECT count(*) FROM media_assets").query(Long.class).single();
    }

    private String key(Result uploaded) {
        return jdbc.sql("SELECT storage_key FROM media_assets WHERE id = ?")
                .param(UUID.fromString(uploaded.json("$.id"))).query(String.class).single();
    }

    private Path publicFile(String url) {
        return root.resolve("public").resolve(url.substring("/media/".length()));
    }
}
