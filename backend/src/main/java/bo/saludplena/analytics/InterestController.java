package bo.saludplena.analytics;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Indicadores")
class InterestController {

    record WhatsappClick(@NotNull InterestService.Place place) {
    }

    private final InterestService interest;

    InterestController(InterestService interest) {
        this.interest = interest;
    }

    @PostMapping("/api/v1/public/events/whatsapp")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Sumar un clic de WhatsApp al total del día; no identifica a nadie")
    void whatsapp(@Valid @RequestBody WhatsappClick body, HttpServletRequest request) {
        interest.whatsappOpened(body.place(), request.getRemoteAddr());
    }

    @GetMapping("/api/v1/admin/analytics/interest")
    @PreAuthorize("hasAuthority('analytics.read')")
    @Operation(summary = "Clics de WhatsApp y búsquedas sin resultados de los últimos días")
    InterestService.Interest interest(@RequestParam(defaultValue = "30") @Min(1) @Max(365) int days) {
        return interest.last(days);
    }
}
