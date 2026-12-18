package bo.saludplena.imports;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

/**
 * Prototipo F1.02: confirma que Apache POI 6.0.1 escribe y lee XLSX en Java 25, y que una fórmula se
 * lee como texto de fórmula, sin evaluarse. Datos sintéticos: el plan prohíbe datos reales en pruebas.
 */
class XlsxPrototypeTest {

    @Test
    void writesAndReadsAProductRowWithExactDecimalPrice() throws Exception {
        byte[] bytes;
        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet("Productos");
            Row header = sheet.createRow(0);
            header.createCell(0).setCellValue("Marca");
            header.createCell(1).setCellValue("Código");
            header.createCell(2).setCellValue("Precio");
            Row row = sheet.createRow(1);
            row.createCell(0).setCellValue("Marca de prueba");
            row.createCell(1).setCellValue("MP-001");
            row.createCell(2).setCellValue("85.00");
            row.createCell(3).setCellFormula("1+1");
            wb.write(out);
            bytes = out.toByteArray();
        }

        try (Workbook wb = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            Row row = wb.getSheet("Productos").getRow(1);
            DataFormatter formatter = new DataFormatter();
            assertThat(formatter.formatCellValue(row.getCell(1))).isEqualTo("MP-001");
            BigDecimal price = new BigDecimal(formatter.formatCellValue(row.getCell(2)));
            assertThat(price).isEqualByComparingTo("85.00");
            assertThat(row.getCell(3).getCellType()).isEqualTo(CellType.FORMULA);
            assertThat(row.getCell(3).getCellFormula()).isEqualTo("1+1");
        }
    }
}
