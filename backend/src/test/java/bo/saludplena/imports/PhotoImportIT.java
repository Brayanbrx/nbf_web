package bo.saludplena.imports;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.catalog.ProductApiTest;
import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import bo.saludplena.support.TestImages;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.Test;

/** F8.02: fotos en ZIP. Cada una llega a su producto y lo que no corresponde se informa sin guardarse. */
class PhotoImportIT extends ProductApiTest {

    private static final String PHOTOS = "/api/v1/admin/imports/photos";
    private static final Path STORED = Path.of("target/media/imports");

    private static byte[] zip(Map<String, byte[]> files) {
        var bytes = new ByteArrayOutputStream();
        try (var zip = new ZipOutputStream(bytes)) {
            for (var file : files.entrySet()) {
                zip.putNextEntry(new ZipEntry(file.getKey()));
                zip.write(file.getValue());
                zip.closeEntry();
            }
        } catch (IOException ex) {
            throw new IllegalStateException(ex);
        }
        return bytes.toByteArray();
    }

    private static byte[] jpeg() {
        return TestImages.jpeg(600, 600);
    }

    private static Result confirm(ApiClient client, Result preview) {
        return client.post(PHOTOS + "/" + preview.<String>json("$.id") + "/confirm", null);
    }

    private List<String> images(Item item) {
        return panel.get(item.path("")).expect(200).json("$.images[*].image.id");
    }

    private static Path stored(Result preview) {
        return STORED.resolve(preview.<String>json("$.id") + ".zip");
    }

    @Test
    void eachPhotoReachesItsProductAndTheRestIsReported() {
        Brand brand = brand("BOB", null);
        Item item = create(brand, "Con fotos", null);
        Item other = create(brand, "Otro", null);
        String first = photo();
        String second = otherPhoto();
        edit(item, Map.of("images", List.of(Map.of("imageId", first), Map.of("imageId", second)))).expect(200);
        // Un código propio que termina en «-2» gana a «la segunda foto de…».
        panel.put(other.path(""), data(other, Map.of("sku", item.sku() + "-2"))).expect(200);

        var files = new LinkedHashMap<String, byte[]>();
        files.put("carpeta/" + item.sku().toLowerCase() + "-3.JPG", jpeg());
        files.put("carpeta/" + item.sku() + ".jpg", jpeg());
        files.put(item.sku() + "-2.png", TestImages.png(600, 600));
        files.put("desconocido.jpg", jpeg());
        files.put("otra/" + item.sku() + ".jpg", jpeg());
        files.put(item.sku() + "-4.jpg", "esto no es una foto".getBytes());
        files.put("leeme.txt", "hola".getBytes());
        files.put("__MACOSX/._x.jpg", new byte[] {1});
        Result preview = panel.photoZip(brand.id(), zip(files)).expect(201);
        assertThat(preview.<Integer>json("$.ready")).isEqualTo(4);
        assertThat(preview.<Integer>json("$.errors")).isEqualTo(3);
        assertThat(preview.<List<String>>json("$.files[?(@.position == 1 && @.action == 'REPLACE')].fileName"))
                .containsExactly(item.sku() + ".jpg");
        assertThat(images(item)).containsExactly(first, second);
        assertThat(stored(preview)).exists();

        Result result = confirm(panel, preview).expect(200);
        assertThat(result.<String>json("$.status")).isEqualTo("DONE");
        assertThat(result.<Integer>json("$.applied")).isEqualTo(3);
        assertThat(result.<Integer>json("$.failed")).isOne();
        assertThat(images(item)).hasSize(3).doesNotContain(first).contains(second);
        assertThat(images(item).get(1)).isEqualTo(second);
        assertThat(images(other)).hasSize(1);
        assertThat(stored(preview)).doesNotExist();
        // La foto reemplazada sigue en la biblioteca.
        assertThat(jdbc.sql("SELECT count(*) FROM media_assets WHERE id = ?").param(UUID.fromString(first))
                .query(Integer.class).single()).isOne();

        int version = version(item);
        confirm(panel, preview).expect(200);
        assertThat(version(item)).isEqualTo(version);
    }

    @Test
    void dangerousOrUselessFilesAreRejectedBeforeBeingKept() throws IOException {
        Brand brand = brand("BOB", null);
        long before = count();
        for (String name : List.of("../../fuera.jpg", "/raiz.jpg", "..\\fuera.jpg", "C:fuera.jpg")) {
            panel.photoZip(brand.id(), zip(Map.of(name, jpeg()))).expect(400, "INVALID_ZIP");
        }
        panel.photoZip(brand.id(), new byte[] {1, 2, 3}).expect(400, "INVALID_ZIP");
        panel.photoZip(brand.id(), zip(Map.of(".DS_Store", new byte[] {1}))).expect(400, "INVALID_ZIP");
        // Bomba: pocos KB que ocupan cientos de MB.
        byte[] blank = new byte[14 * 1024 * 1024];
        var bomb = new LinkedHashMap<String, byte[]>();
        for (int i = 0; i < 9; i++) {
            bomb.put("b" + i + ".jpg", blank);
        }
        byte[] small = zip(bomb);
        assertThat(small.length).isLessThan(300_000);
        panel.photoZip(brand.id(), small).expect(400, "INVALID_ZIP");
        panel.photoZip(brand.id(), zip(Map.of("x.jpg", new byte[15 * 1024 * 1024 + 1]))).expect(400, "INVALID_ZIP");
        var many = new LinkedHashMap<String, byte[]>();
        for (int i = 0; i < 201; i++) {
            many.put("f" + i + ".jpg", new byte[] {1});
        }
        panel.photoZip(brand.id(), zip(many)).expect(400, "INVALID_ZIP");
        panel.photoZip(UUID.randomUUID().toString(), zip(Map.of("a.jpg", jpeg()))).expect(400);
        assertThat(count()).isEqualTo(before);
    }

    @Test
    void itIsPrivateAndConfirmingNeedsEveryPermission() {
        Brand brand = brand("BOB", null);
        Item item = create(brand, "Protegido", null);
        ApiClient reviewer = loggedInAdmin(createUserWith("catalog.import.preview", "catalog.import.confirm"));
        Result preview = reviewer.photoZip(brand.id(), zip(Map.of(item.sku() + ".jpg", jpeg()))).expect(201);
        confirm(reviewer, preview).expect(403, "FORBIDDEN");
        confirm(panel, preview).expect(404);
        panel.get(PHOTOS + "/" + preview.<String>json("$.id")).expect(404);
        reviewer.get("/api/v1/admin/imports/" + preview.<String>json("$.id")).expect(404);
        assertThat(images(item)).isEmpty();
    }

    private static long count() throws IOException {
        if (!Files.isDirectory(STORED)) {
            return 0;
        }
        try (var files = Files.list(STORED)) {
            return files.count();
        }
    }
}
