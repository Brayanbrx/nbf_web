package bo.saludplena.media;

import bo.saludplena.shared.web.ApiException;
import bo.saludplena.shared.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/admin/media")
@Tag(name = "Imágenes")
class MediaController {

    private final MediaService media;

    MediaController(MediaService media) {
        this.media = media;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('media.read')")
    @Operation(summary = "Listar imágenes, de la más reciente a la más antigua")
    PageResponse<MediaAsset> list(
            @RequestParam(required = false) MediaPurpose purpose,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = PageResponse.DEFAULT_SIZE) int size) {
        return media.page(purpose, page, size);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('media.upload')")
    @Operation(summary = "Subir una imagen JPG, PNG o WebP de hasta 15 MB y 40 megapíxeles")
    MediaAsset upload(@RequestParam MediaPurpose purpose, @RequestParam MultipartFile file) throws IOException {
        if (file.isEmpty()) {
            throw ApiException.invalidField("file", "El archivo está vacío.");
        }
        if (file.getSize() > MediaService.MAX_BYTES) {
            throw new ApiException(HttpStatus.CONTENT_TOO_LARGE, "FILE_TOO_LARGE", "La imagen supera los 15 MB.");
        }
        Path temporary = Files.createTempFile("upload", ".img");
        try {
            file.transferTo(temporary);
            return media.upload(purpose, file.getOriginalFilename(), temporary);
        } finally {
            Files.deleteIfExists(temporary);
        }
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('media.delete')")
    @Operation(summary = "Eliminar una imagen que no se usa")
    void delete(@PathVariable UUID id) {
        media.delete(id);
    }
}
