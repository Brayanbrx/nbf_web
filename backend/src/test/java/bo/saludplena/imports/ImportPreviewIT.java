package bo.saludplena.imports;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.catalog.ProductApiTest;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.UUID;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

class ImportPreviewIT extends ProductApiTest {
    private static final String IMPORTS = "/api/v1/admin/imports";

    @Test
    void previewIsPrivateTemporaryAndNeverMutatesProducts() throws IOException {
        var brand = brand("USD", "9.80");
        var old = create(brand, "Existente", "25.00");
        var other = loggedInAdmin(createUserWith("catalog.import.preview"));
        var bytes = new ByteArrayOutputStream();
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(panel.get(IMPORTS + "/template")
                .response().getContentAsByteArray()))) {
            var sheet = book.getSheet("Productos");
            int i = 0;
            for (String code : new String[] {old.sku(), "001", "dup", "DUP", "formula", "neg", "cat"}) {
                var row = sheet.createRow(++i);
                row.createCell(0).setCellValue(brand.name());
                row.createCell(1).setCellValue(code);
                if (i != 1) row.createCell(2).setCellValue("Nuevo");
                row.createCell(5).setCellValue(i == 6 ? "-1" : "3,25");
                row.createCell(6).setCellValue("999");
            }
            sheet.getRow(5).getCell(2).setCellFormula("1+1");
            sheet.getRow(7).createCell(3).setCellValue("Inexistente " + unique());
            book.write(bytes);
        }
        var result = panel.workbook("catalogo.xlsx", bytes.toByteArray()).expect(201);
        assertThat(result.<Integer>json("$.creates")).isOne();
        assertThat(result.<Integer>json("$.updates")).isOne();
        assertThat(result.<Integer>json("$.errors")).isEqualTo(5);
        String id = result.json("$.id");
        String path = IMPORTS + "/" + id;
        var page = panel.get(path + "?size=1").expect(200);
        assertThat(page.<String>json("$.rows.items[0].name")).isEqualTo("Existente");
        assertThat(page.<String>json("$.rows.items[0].price")).isEqualTo("31.85");
        assertThat(page.<Integer>json("$.rows.total")).isEqualTo(7);
        assertThat(panel.get(path + "?errorsOnly=true").expect(200).<Integer>json("$.rows.total")).isEqualTo(5);
        other.get(path).expect(404);
        other.get(path + "/errors").expect(404);
        try (var report = new XSSFWorkbook(new ByteArrayInputStream(panel.get(path + "/errors")
                .response().getContentAsByteArray()))) {
            assertThat(report.getSheet("Errores").getLastRowNum()).isEqualTo(5);
        }
        assertThat(version(old)).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM products WHERE brand_id=?").param(UUID.fromString(brand.id()))
                .query(Integer.class).single()).isOne();
        jdbc.sql("UPDATE import_jobs SET expires_at=now() WHERE id=?").param(UUID.fromString(id)).update();
        panel.get(path).expect(404);
    }

    @Test
    void ownExportNeedsNoChangesAndInvalidFilesAreRejected() {
        var item = create(brand("BOB", null), "Prueba", null);
        byte[] export = panel.get(PRODUCTS + "/export").response().getContentAsByteArray();
        var result = panel.workbook("archivo.xlsx", export).expect(201);
        assertThat(result.<Integer>json("$.unchanged")).isPositive();
        assertThat(result.<Integer>json("$.updates")).isZero();
        assertThat(version(item)).isZero();
        panel.workbook("archivo.xlsm", export).expect(400, "INVALID_WORKBOOK");
        panel.workbook("archivo.xlsx", new byte[] {1, 2}).expect(400, "INVALID_WORKBOOK");
        panel.withoutCsrf().workbook("archivo.xlsx", export).expect(403);
    }
}
