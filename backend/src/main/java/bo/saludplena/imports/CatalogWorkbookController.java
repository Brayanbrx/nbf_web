package bo.saludplena.imports;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.http.HttpHeaders;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
@Tag(name = "Excel")
class CatalogWorkbookController {
    private static final String XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private final CatalogWorkbook workbook;

    CatalogWorkbookController(CatalogWorkbook workbook) {
        this.workbook = workbook;
    }

    @GetMapping(value = "/imports/template", produces = XLSX)
    @PreAuthorize("hasAuthority('catalog.import.preview')")
    @Operation(summary = "Descargar la plantilla de productos e instrucciones")
    @ApiResponse(responseCode = "200", description = "Plantilla XLSX",
            content = @Content(mediaType = XLSX, schema = @Schema(type = "string", format = "binary")))
    void template(HttpServletResponse response) throws IOException {
        download(response, true);
    }

    @GetMapping(value = "/products/export", produces = XLSX)
    @PreAuthorize("hasAuthority('catalog.export')")
    @Operation(summary = "Descargar el catálogo completo en Excel, incluidos borradores y archivados")
    @ApiResponse(responseCode = "200", description = "Catálogo XLSX",
            content = @Content(mediaType = XLSX, schema = @Schema(type = "string", format = "binary")))
    void export(HttpServletResponse response) throws IOException {
        download(response, false);
    }

    private void download(HttpServletResponse response, boolean template) throws IOException {
        String name = template ? "plantilla-productos" : "catalogo";
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + name + ".xlsx\"");
        response.setContentType(XLSX);
        workbook.write(response.getOutputStream(), template);
    }
}
