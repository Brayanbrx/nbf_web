package bo.saludplena.imports;

import bo.saludplena.catalog.Availability;
import bo.saludplena.catalog.CatalogExport;
import bo.saludplena.catalog.CatalogExport.Entry;
import bo.saludplena.catalog.Presentation;
import bo.saludplena.content.StoreIdentity;
import java.io.IOException;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.util.List;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.springframework.stereotype.Service;

/** Plantilla y exportación comparten columnas. La hoja se escribe por bloques en el directorio temporal. */
@Service
class CatalogWorkbook {
    static final List<String> HEADERS = List.of("Marca", "Código", "Nombre", "Categoría", "Moneda",
            "Precio base", "Precio (Bs)", "Disponibilidad", "Presentación", "Contenido neto",
            "Objetivos de bienestar", "Descripción", "Ingredientes", "Modo de uso", "Advertencias",
            "Alérgenos", "Producto estrella", "Estado");
    private static final int[] WIDTHS = {24, 20, 34, 34, 12, 16, 16, 20, 18, 20, 32, 42, 40, 40, 40, 26, 22, 18};
    private final CatalogExport catalog;

    private final StoreIdentity identity;

    CatalogWorkbook(CatalogExport catalog, StoreIdentity identity) {
        this.catalog = catalog;
        this.identity = identity;
    }

    void write(OutputStream output, boolean template) throws IOException {
        try (SXSSFWorkbook workbook = new SXSSFWorkbook(100)) {
            workbook.setCompressTempFiles(true);
            CellStyle header = headerStyle(workbook);
            CellStyle text = workbook.createCellStyle();
            text.setDataFormat(workbook.createDataFormat().getFormat("@"));
            Sheet products = workbook.createSheet("Productos");
            products.createFreezePane(2, 1);
            for (int i = 0; i < HEADERS.size(); i++) {
                products.setColumnWidth(i, WIDTHS[i] * 256);
                products.setDefaultColumnStyle(i, text);
            }
            writeRow(products, 0, header, HEADERS.toArray(String[]::new));
            if (!template) {
                catalog.forEach(entry -> writeProduct(products, text, entry));
            }
            products.setAutoFilter(new CellRangeAddress(0, Math.max(1, products.getLastRowNum()), 0, HEADERS.size() - 1));
            instructions(workbook, header, text);
            workbook.write(output);
        }
    }

    void report(OutputStream output, List<ImportService.ImportRow> rows) throws IOException {
        try (var book = new SXSSFWorkbook(100)) {
            var sheet = book.createSheet("Errores");
            sheet.createFreezePane(0, 1);
            sheet.setDefaultColumnWidth(24);
            sheet.setColumnWidth(4, 100 * 256);
            writeRow(sheet, 0, headerStyle(book), "Fila", "Marca", "Código", "Nombre", "Motivo");
            var style = book.createCellStyle();
            style.setWrapText(true);
            for (var row : rows) {
                writeRow(sheet, sheet.getLastRowNum() + 1, style, Integer.toString(row.number()),
                        row.brand(), row.sku(), row.name(),
                        row.failure() == null ? row.reason() : row.failure());
            }
            book.write(output);
        }
    }

    private static void writeProduct(Sheet sheet, CellStyle text, Entry product) {
        writeRow(sheet, sheet.getLastRowNum() + 1, text, values(product));
    }

    static String label(Availability availability) {
        return switch (availability) {
            case AVAILABLE -> "Disponible";
            case ON_REQUEST -> "A pedido";
            case OUT_OF_STOCK -> "Agotado";
        };
    }

    static String label(Presentation presentation) {
        return switch (presentation) {
            case CAPSULES -> "Cápsulas";
            case POWDER -> "Polvo";
            case DRINK -> "Bebida";
            case CREAM -> "Crema";
            case OTHER -> "Otra";
        };
    }

    static String[] values(Entry product) {
        String status = switch (product.status()) {
            case DRAFT -> "Borrador";
            case PUBLISHED -> "Publicado";
            case ARCHIVED -> "Archivado";
        };
        return new String[] { product.brand(), product.sku(), product.name(),
                product.category(), product.currency(), decimal(product.basePrice()), decimal(product.price()),
                label(product.availability()), label(product.presentation()), product.netContent(), product.goals(), product.description(),
                product.ingredients(), product.directions(), product.warnings(), product.allergens(),
                product.featured() ? "Sí" : "No", status };
    }

    private static String decimal(BigDecimal amount) {
        return amount == null ? null : amount.toPlainString();
    }

    private static void writeRow(Sheet sheet, int index, CellStyle style, String... values) {
        Row row = sheet.createRow(index);
        for (int i = 0; i < values.length; i++) {
            // El tipo de celda es explícito incluso para códigos con ceros y texto que empieza por '='.
            var cell = row.createCell(i, CellType.STRING);
            cell.setCellStyle(style);
            cell.setCellValue(values[i] == null ? "" : values[i]);
        }
    }

    private static CellStyle headerStyle(Workbook workbook) {
        var font = workbook.createFont();
        font.setBold(true);
        font.setColor(IndexedColors.WHITE.getIndex());
        var style = workbook.createCellStyle();
        style.setFont(font);
        style.setFillForegroundColor(IndexedColors.DARK_BLUE.getIndex());
        style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        return style;
    }

    private void instructions(Workbook workbook, CellStyle header, CellStyle text) {
        Sheet sheet = workbook.createSheet("Instrucciones");
        sheet.setColumnWidth(0, 256 * 28);
        sheet.setColumnWidth(1, 256 * 106);
        sheet.createFreezePane(0, 1);
        writeRow(sheet, 0, header, identity.name(), "Cómo llenar la hoja Productos");
        writeRow(sheet, 1, text, "Marca y código", "Usa una marca existente. El código identifica al producto dentro de la marca.");
        writeRow(sheet, 2, text, "Nombre y categoría", "Escribe la ruta completa de la categoría. Separa los niveles con >.");
        writeRow(sheet, 3, text, "Precio base", "Escribe el precio público en la moneda de la marca, con dos decimales. Ejemplo 85.00");
        writeRow(sheet, 4, text, "Moneda y precio (Bs)", "Son informativos. El sistema calcula el precio en bolivianos con el tipo de cambio de la marca.");
        writeRow(sheet, 5, text, "Disponibilidad", "Disponible, A pedido o Agotado.");
        writeRow(sheet, 6, text, "Presentación", "Cápsulas, Polvo, Bebida, Crema u Otra. Pon el contenido neto en su propia columna.");
        writeRow(sheet, 7, text, "Objetivos de bienestar", "Separa los nombres con punto y coma.");
        writeRow(sheet, 8, text, "Producto estrella", "Sí o No, hasta 12 por marca. El estado es informativo: importar no publica ni archiva.");
        writeRow(sheet, 9, text, "Edición", "Conserva los encabezados. Usa texto, sin fórmulas ni macros. Una celda vacía conserva el dato actual.");
    }
}
