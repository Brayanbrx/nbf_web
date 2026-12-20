package bo.saludplena.imports;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/admin/imports")
@Tag(name = "Excel")
class ImportController {
    private static final String XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private final WorkbookReader reader;
    private final ImportService imports;
    private final CatalogWorkbook workbook;
    private final PhotoImportService photos;

    ImportController(WorkbookReader reader, ImportService imports, CatalogWorkbook workbook,
            PhotoImportService photos) {
        this.reader = reader;
        this.imports = imports;
        this.workbook = workbook;
        this.photos = photos;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('catalog.import.preview')")
    @Operation(summary = "Preparar una vista previa de Excel sin cambiar productos")
    ImportService.ImportSummary prepare(@RequestParam MultipartFile file) {
        return imports.prepare(reader.read(file));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('catalog.import.preview')")
    @Operation(summary = "Consultar una vista previa propia vigente")
    ImportService.ImportPreview preview(@PathVariable UUID id, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size, @RequestParam(defaultValue = "false") boolean errorsOnly) {
        return imports.preview(id, page, size, errorsOnly);
    }

    @PostMapping("/{id}/confirm")
    @PreAuthorize("hasAuthority('catalog.import.confirm')")
    @Operation(summary = "Guardar las filas correctas; se repite hasta que pending sea 0",
            description = "Cada fila exige además los permisos de lo que cambia: crear, editar, precio o destacar. "
                    + "Importar nunca publica, archiva ni elimina productos.")
    ImportService.ImportSummary confirm(@PathVariable UUID id) {
        return imports.confirm(id);
    }

    @PostMapping(value = "/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('catalog.import.preview')")
    @Operation(summary = "Revisar un ZIP de fotos de una marca sin cambiar productos")
    PhotoImportService.PhotoImport preparePhotos(@RequestParam UUID brandId, @RequestParam MultipartFile file) {
        return photos.prepare(brandId, file);
    }

    @GetMapping("/photos/{id}")
    @PreAuthorize("hasAuthority('catalog.import.preview')")
    @Operation(summary = "Consultar un ZIP de fotos propio")
    PhotoImportService.PhotoImport photos(@PathVariable UUID id) {
        return photos.view(id);
    }

    @PostMapping("/photos/{id}/confirm")
    @PreAuthorize("hasAuthority('catalog.import.confirm') and hasAuthority('media.upload')"
            + " and hasAuthority('products.update')")
    @Operation(summary = "Guardar las fotos; se repite hasta que pending sea 0")
    PhotoImportService.PhotoImport confirmPhotos(@PathVariable UUID id) {
        return photos.confirm(id);
    }

    @GetMapping(value = "/{id}/errors", produces = XLSX)
    @PreAuthorize("hasAuthority('catalog.import.preview')")
    @Operation(summary = "Descargar las filas que no se guardaron, con su motivo")
    @ApiResponse(responseCode = "200", description = "Informe XLSX",
            content = @Content(mediaType = XLSX, schema = @Schema(type = "string", format = "binary")))
    void errors(@PathVariable UUID id, HttpServletResponse response) throws IOException {
        var rows = imports.errors(id);
        response.setContentType(XLSX);
        response.setHeader("Content-Disposition", "attachment; filename=\"errores-productos.xlsx\"");
        workbook.report(response.getOutputStream(), rows);
    }
}
