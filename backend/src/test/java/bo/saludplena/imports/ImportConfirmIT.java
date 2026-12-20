package bo.saludplena.imports;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.catalog.ProductApiTest;
import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

/** F8.02: confirmar guarda lo revisado, una sola vez, sin borrar, publicar ni pisar cambios ajenos. */
class ImportConfirmIT extends ProductApiTest {

    private static final String IMPORTS = "/api/v1/admin/imports";

    /** Columnas por posición: 2 nombre, 3 categoría, 5 precio base, 7 disponibilidad, 11 descripción… */
    private byte[] book(List<Map<Integer, String>> rows) {
        var bytes = new ByteArrayOutputStream();
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(panel.get(IMPORTS + "/template")
                .response().getContentAsByteArray()))) {
            var sheet = book.getSheet("Productos");
            int number = 0;
            for (var cells : rows) {
                var row = sheet.createRow(++number);
                cells.forEach((column, value) -> row.createCell(column).setCellValue(value));
            }
            book.write(bytes);
        } catch (IOException ex) {
            throw new IllegalStateException(ex);
        }
        return bytes.toByteArray();
    }

    private Result prepare(ApiClient client, List<Map<Integer, String>> rows) {
        return client.workbook("catalogo.xlsx", book(rows)).expect(201);
    }

    private static Result confirm(ApiClient client, Result preview) {
        return client.post(IMPORTS + "/" + preview.<String>json("$.id") + "/confirm", null);
    }

    private static void assertCounts(Result summary, int applied, int failed) {
        assertThat(summary.<Integer>json("$.applied")).isEqualTo(applied);
        assertThat(summary.<Integer>json("$.failed")).isEqualTo(failed);
        assertThat(summary.<Integer>json("$.pending")).isZero();
        assertThat(summary.<String>json("$.status")).isEqualTo("DONE");
    }

    private Map<String, Object> product(Brand brand, String sku) {
        return jdbc.sql("SELECT * FROM products WHERE brand_id = ? AND sku = ?")
                .params(UUID.fromString(brand.id()), sku).query().singleRow();
    }

    private static String text(Object value) {
        return value == null ? null : value.toString();
    }

    @Test
    void savesNewDraftsAndChangesWithoutTouchingEmptyColumnsOrPublication() {
        Brand brand = brand("USD", "9.80");
        publish(brand);
        String root = "Raíz " + unique();
        String parent = category(root, null);
        String child = category("Hija", parent);
        Item live = published(brand, "Publicado", "25.00", child, Map.of("description", "Texto propio"));
        Item quiet = create(brand, "Sin cambios", "10.00");
        Item absent = create(brand, "No viene en el archivo", "10.00");
        int quietVersion = version(quiet);

        Result preview = prepare(panel, List.of(
                Map.of(0, brand.name(), 1, "nuevo-1", 2, "Producto nuevo", 3, root + " > Hija", 5, "3,25",
                        7, "Agotado", 8, "Crema", 11, "Descripción nueva", 16, "Sí"),
                Map.of(0, brand.name().toUpperCase(), 1, live.sku(), 5, "30.00", 7, "A pedido"),
                Map.of(0, brand.name(), 1, quiet.sku(), 2, "Sin cambios"),
                Map.of(0, "No existe", 1, "X", 2, "Mala")));
        assertThat(preview.<Integer>json("$.pending")).isEqualTo(2);
        assertCounts(confirm(panel, preview).expect(200), 2, 0);

        var created = product(brand, "NUEVO-1");
        assertThat(created).containsEntry("publication_status", "DRAFT").containsEntry("availability", "OUT_OF_STOCK")
                .containsEntry("presentation", "CREAM").containsEntry("description", "Descripción nueva")
                .containsEntry("category_id", UUID.fromString(child));
        assertThat(text(created.get("price"))).isEqualTo("31.85");
        var changed = product(brand, live.sku());
        assertThat(changed).containsEntry("publication_status", "PUBLISHED").containsEntry("name", "Publicado")
                .containsEntry("availability", "ON_REQUEST").containsEntry("description", "Texto propio")
                .containsEntry("slug", live.slug());
        assertThat(text(changed.get("price"))).isEqualTo("294.00");
        assertThat(panel.get(live.path("")).expect(200).<List<Object>>json("$.images")).hasSize(1);
        assertThat(version(quiet)).isEqualTo(quietVersion);
        assertThat(version(absent)).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM brand_featured_products WHERE brand_id = ?")
                .param(UUID.fromString(brand.id())).query(Integer.class).single()).isOne();

        // Repetir la confirmación devuelve lo mismo y no guarda nada más.
        int versionAfter = version(live);
        assertCounts(confirm(panel, preview).expect(200), 2, 0);
        assertThat(version(live)).isEqualTo(versionAfter);
        assertThat(jdbc.sql("SELECT count(*) FROM audit_logs WHERE action = 'import.confirmed' AND resource_id = ?")
                .param(preview.<String>json("$.id")).query(Integer.class).single()).isOne();

        // Lo exportado después vuelve a entrar sin cambios.
        byte[] export = panel.get(PRODUCTS + "/export").response().getContentAsByteArray();
        Result again = panel.workbook("archivo.xlsx", export).expect(201);
        assertThat(again.<Integer>json("$.creates")).isZero();
        assertThat(again.<Integer>json("$.updates")).isZero();
        assertThat(again.<Integer>json("$.errors")).isZero();
    }

    @Test
    void whatChangedAfterThePreviewIsReportedAndTheRestIsSaved() throws IOException {
        Brand brand = brand("USD", "10.00");
        Item edited = create(brand, "Editado", "5.00");
        Item fine = create(brand, "Correcto", "5.00");
        Result preview = prepare(panel, List.of(
                Map.of(0, brand.name(), 1, edited.sku(), 2, "Nombre del archivo"),
                Map.of(0, brand.name(), 1, "repetido", 2, "Nuevo"),
                Map.of(0, brand.name(), 1, fine.sku(), 2, "Nombre nuevo")));
        edit(edited, Map.of("name", "Nombre del panel")).expect(200);
        panel.post(PRODUCTS, Map.of("brandId", brand.id(), "name", "Otro", "slug", "r-" + unique(),
                "sku", "REPETIDO")).expect(201);

        assertCounts(confirm(panel, preview).expect(200), 1, 2);
        assertThat(product(brand, edited.sku())).containsEntry("name", "Nombre del panel");
        assertThat(product(brand, "REPETIDO")).containsEntry("name", "Otro");
        assertThat(product(brand, fine.sku())).containsEntry("name", "Nombre nuevo");

        String path = IMPORTS + "/" + preview.<String>json("$.id");
        assertThat(panel.get(path + "?errorsOnly=true").expect(200).<String>json("$.rows.items[0].failure"))
                .contains("después de la vista previa");
        try (var report = new XSSFWorkbook(new ByteArrayInputStream(panel.get(path + "/errors")
                .response().getContentAsByteArray()))) {
            var sheet = report.getSheet("Errores");
            assertThat(sheet.getLastRowNum()).isEqualTo(2);
            assertThat(sheet.getRow(1).getCell(4).getStringCellValue()).contains("después de la vista previa");
        }
    }

    @Test
    void aNewExchangeRateNeverSavesAPriceNobodySaw() {
        Brand brand = brand("USD", "10.00");
        Item item = create(brand, "Con precio", "5.00");
        Result preview = prepare(panel, List.of(
                Map.of(0, brand.name(), 1, item.sku(), 5, "6.00"),
                Map.of(0, brand.name(), 1, "NUEVO", 2, "Nuevo", 5, "7.00")));
        // Solo cambia el tipo de cambio: los productos no cambian de versión.
        jdbc.sql("UPDATE brands SET exchange_rate = 11 WHERE id = ?").param(UUID.fromString(brand.id())).update();

        assertCounts(confirm(panel, preview).expect(200), 0, 2);
        assertThat(text(product(brand, item.sku()).get("base_price"))).isEqualTo("5.00");
        assertThat(jdbc.sql("SELECT count(*) FROM products WHERE brand_id = ?").param(UUID.fromString(brand.id()))
                .query(Integer.class).single()).isOne();
    }

    @Test
    void pricesAndFeaturedProductsNeedTheirOwnPermissionAlsoWhenConfirming() {
        Brand brand = brand("BOB", null);
        Item item = create(brand, "Protegido", "5.00");
        UUID role = createRole("catalog.import.preview", "catalog.import.confirm", "products.read",
                "products.create", "products.update", "products.price.update");
        ApiClient editor = loggedInAdmin(createUser(role));
        Result preview = prepare(editor, List.of(
                Map.of(0, brand.name(), 1, item.sku(), 5, "9.00"),
                Map.of(0, brand.name(), 1, "ESTRELLA", 2, "Estrella", 16, "Sí")));
        assertThat(preview.<Integer>json("$.errors")).isOne();
        assertThat(preview.<Integer>json("$.updates")).isOne();

        // El permiso se retira entre la revisión y la confirmación.
        jdbc.sql("DELETE FROM role_permissions WHERE role_id = ? AND permission_code = 'products.price.update'")
                .param(role).update();
        ApiClient other = loggedInAdmin(createUserWith("catalog.import.preview", "catalog.import.confirm"));
        confirm(other, preview).expect(404);
        Result result = confirm(editor, preview);
        if (result.response().getStatus() == 200) {
            assertCounts(result, 0, 1);
        }
        assertThat(text(product(brand, item.sku()).get("price"))).isEqualTo("5.00");

        ApiClient reviewer = loggedInAdmin(createUserWith("catalog.import.preview"));
        Result own = prepare(reviewer, List.of(Map.of(0, brand.name(), 1, "SIN-PERMISO", 2, "Nuevo")));
        assertThat(own.<Integer>json("$.errors")).isOne();
        confirm(reviewer, own).expect(403, "FORBIDDEN");
    }

    @Test
    void simultaneousConfirmationsSaveEachRowOnce() throws Exception {
        Brand brand = brand("BOB", null);
        var rows = new java.util.ArrayList<Map<Integer, String>>();
        for (int i = 1; i <= 40; i++) {
            rows.add(Map.of(0, brand.name(), 1, "C-" + i, 2, "Mismo nombre", 5, "5.00"));
        }
        Result preview = prepare(panel, rows);
        Callable<Result> task = () -> confirm(panel, preview);
        try (var pool = Executors.newFixedThreadPool(3)) {
            for (var done : pool.invokeAll(List.of(task, task, task))) {
                done.get().expect(200);
            }
        }
        assertCounts(confirm(panel, preview).expect(200), 40, 0);
        assertThat(jdbc.sql("SELECT count(DISTINCT slug) FROM products WHERE brand_id = ? AND version = "
                        + "(SELECT min(version) FROM products WHERE brand_id = ?)")
                .params(UUID.fromString(brand.id()), UUID.fromString(brand.id()))
                .query(Integer.class).single()).isEqualTo(40);
    }
}
