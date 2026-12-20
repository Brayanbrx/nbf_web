package bo.saludplena.imports;

import bo.saludplena.shared.web.ApiException;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import org.apache.commons.compress.archivers.zip.ZipArchiveInputStream;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

@Component
class WorkbookReader {
    record Line(int number, List<String> cells, String error) {}
    record Upload(String checksum, List<Line> lines) {}

    private static final int MAX_BYTES = 5 * 1024 * 1024;
    private static final int MAX_ROWS = 1000;
    private static final int COLUMNS = CatalogWorkbook.HEADERS.size();

    Upload read(MultipartFile file) {
        if (file.isEmpty() || file.getSize() > MAX_BYTES || file.getOriginalFilename() == null
                || !file.getOriginalFilename().toLowerCase(Locale.ROOT).endsWith(".xlsx")) {
            throw invalid("Elige un archivo .xlsx de hasta 5 MB.");
        }
        try {
            byte[] bytes = file.getBytes();
            checkPackage(bytes);
            try (var book = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
                var sheet = book.getSheet("Productos");
                if (book.isMacroEnabled() || !book.getExternalLinksTable().isEmpty() || sheet == null
                        || sheet.getRow(0) == null || book.getNumberOfSheets() > 2) {
                    throw invalid("Usa la plantilla de Productos sin macros ni enlaces externos.");
                }
                if (sheet.getLastRowNum() > MAX_ROWS) {
                    throw invalid("La hoja admite hasta 1.000 filas de productos.");
                }
                List<Line> lines = new ArrayList<>();
                int characters = 0;
                for (var row : sheet) {
                    int index = row.getRowNum();
                    List<String> values = new ArrayList<>(COLUMNS);
                    String error = row.getLastCellNum() > COLUMNS ? "Hay columnas adicionales." : "";
                    for (int i = 0; i < COLUMNS; i++) {
                        var cell = sheet.getRow(index).getCell(i);
                        String value = "";
                        if (cell != null) {
                            if (cell.getCellType() == CellType.STRING) {
                                value = cell.getStringCellValue().strip();
                            } else if (cell.getCellType() == CellType.NUMERIC) {
                                value = cell.getRawValue();
                            } else if (cell.getCellType() != CellType.BLANK) {
                                error = "Usa texto o números sin fórmulas ni errores en " + CatalogWorkbook.HEADERS.get(i) + ".";
                            }
                        }
                        if (value == null || value.indexOf('\0') >= 0 || value.length() > 4000) {
                            error = "Celda inválida o demasiado larga en " + CatalogWorkbook.HEADERS.get(i) + ".";
                            value = "";
                        }
                        characters += value.length();
                        if (characters > 4_000_000) throw invalid("Divide el contenido en varios archivos.");
                        values.add(value);
                    }
                    if (index == 0) {
                        if (!values.equals(CatalogWorkbook.HEADERS) || !error.isEmpty()) {
                            throw invalid("Conserva los encabezados y el orden de la plantilla.");
                        }
                    } else if (!error.isEmpty() || values.stream().anyMatch(s -> !s.isBlank())) {
                        lines.add(new Line(index + 1, values, error));
                    }
                }
                if (lines.isEmpty()) throw invalid("Agrega al menos un producto debajo de los encabezados.");
                return new Upload(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)), lines);
            }
        } catch (ApiException ex) {
            throw ex;
        } catch (IOException | RuntimeException ex) {
            throw invalid("No se pudo leer el Excel. Usa una copia de la plantilla sin contraseña.");
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    // Medir bytes reales antes de crear objetos POI. No extraer rutas al sistema de archivos.
    private static void checkPackage(byte[] bytes) throws IOException {
        var names = new HashSet<String>();
        int total = 0;
        // SXSSF escribe descriptores ZIP64 aun en archivos pequeños.
        try (var zip = new ZipArchiveInputStream(new ByteArrayInputStream(bytes))) {
            byte[] buffer = new byte[8192];
            for (var part = zip.getNextEntry(); part != null; part = zip.getNextEntry()) {
                String name = part.getName().toLowerCase(Locale.ROOT);
                if (!names.add(name) || names.size() > 128 || name.contains("..") || name.startsWith("/")
                        || name.contains("\\") || name.contains(":") || name.endsWith(".bin")
                        || name.contains("vbaproject") || name.startsWith("xl/embeddings/")
                        || name.startsWith("xl/externallinks/") || name.startsWith("xl/macrosheets/")) {
                    throw invalid("El archivo incluye componentes no admitidos.");
                }
                for (int n; (n = zip.read(buffer)) != -1;) {
                    total += n;
                    if (total > 12 * 1024 * 1024) throw invalid("El Excel supera los 12 MB al descomprimirse.");
                }
            }
        }
        if (!names.contains("[content_types].xml") || !names.contains("xl/workbook.xml")) {
            throw invalid("El archivo no es un libro XLSX.");
        }
    }

    private static ApiException invalid(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_WORKBOOK", message);
    }
}
