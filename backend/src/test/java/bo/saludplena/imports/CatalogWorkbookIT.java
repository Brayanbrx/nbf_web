package bo.saludplena.imports;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.catalog.ProductApiTest;
import bo.saludplena.support.ApiClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

class CatalogWorkbookIT extends ProductApiTest {
    private static final String TEMPLATE = "/api/v1/admin/imports/template";
    private static final String EXPORT = PRODUCTS + "/export";

    @Test
    void templateContainsInstructionsAndNoCatalogData() throws IOException {
        create(brand("BOB", null), "Privado", null);
        var importer = loggedInAdmin(createUserWith("catalog.import.preview"));
        importer.get(EXPORT).expect(403);
        try (var book = download(importer, TEMPLATE, "plantilla-productos.xlsx")) {
            var products = book.getSheet("Productos");
            assertThat(products.getPhysicalNumberOfRows()).isOne();
            assertThat(products.getRow(0).getLastCellNum()).isEqualTo((short) 18);
            assertThat(products.getRow(0).getCell(5).getStringCellValue()).isEqualTo("Precio base");
            assertThat(products.getRow(0).getCell(6).getStringCellValue()).isEqualTo("Precio (Bs)");
            assertThat(book.getSheet("Instrucciones").getLastRowNum()).isPositive();
        }
    }

    @Test
    void exportPreservesPricesCodesAndLiteralText() throws IOException {
        var brand = brand("USD", "9.80");
        var item = create(brand, "Producto", "85.00");
        var parent = "Raíz " + unique();
        var child = "Hija " + unique();
        var goalId = goal();
        edit(item, Map.of("sku", "0007", "description", "=1+1", "goalIds", List.of(goalId),
                "categoryId", category(child, category(parent, null)))).expect(200);
        var exporter = loggedInAdmin(createUserWith("catalog.export"));
        exporter.get(TEMPLATE).expect(403);
        try (var book = download(exporter, EXPORT, "catalogo.xlsx")) {
            var products = book.getSheet("Productos");
            var row = java.util.stream.StreamSupport.stream(products.spliterator(), false)
                    .filter(r -> r.getCell(0).getStringCellValue().equals(brand.name()))
                    .findFirst().orElseThrow();
            assertThat(row.getCell(1).getStringCellValue()).isEqualTo("0007");
            assertThat(row.getCell(3).getStringCellValue()).isEqualTo(parent + " > " + child);
            assertThat(row.getCell(4).getStringCellValue()).isEqualTo("USD");
            assertThat(row.getCell(5).getStringCellValue()).isEqualTo("85.00");
            assertThat(row.getCell(6).getStringCellValue()).isEqualTo("833.00");
            assertThat(row.getCell(10).getStringCellValue()).isEqualTo(slugOf("wellness_goals", goalId));
            assertThat(row.getCell(11).getCellType()).isEqualTo(CellType.STRING);
            assertThat(row.getCell(11).getStringCellValue()).isEqualTo("=1+1");
            assertThat(row.getCell(17).getStringCellValue()).isEqualTo("Borrador");
        }
    }

    private XSSFWorkbook download(ApiClient client, String path, String name) throws IOException {
        var response = client.get(path).response();
        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(response.getHeader("Content-Disposition")).isEqualTo("attachment; filename=\"" + name + "\"");
        assertThat(response.getContentType()).contains("spreadsheetml.sheet");
        return new XSSFWorkbook(new ByteArrayInputStream(response.getContentAsByteArray()));
    }
}
