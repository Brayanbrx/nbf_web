package bo.saludplena.catalog;

import bo.saludplena.catalog.WellnessGoalService.GoalView;
import bo.saludplena.shared.slug.Slug;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/wellness-goals")
@Tag(name = "Objetivos de bienestar")
class WellnessGoalController {

    record CreateGoalRequest(@NotBlank @Size(max = 80) String name, @Slug String slug,
            @NotNull WellnessGoal.Icon icon) {
    }

    record UpdateGoalRequest(@NotBlank @Size(max = 80) String name, @Slug String slug,
            @NotNull WellnessGoal.Icon icon, @NotNull Boolean active, @NotNull Integer version) {
    }

    record GoalOrderRequest(@NotNull @Size(max = 500) List<@NotNull UUID> ids) {
    }

    private final WellnessGoalService goals;

    WellnessGoalController(WellnessGoalService goals) {
        this.goals = goals;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('wellness.read')")
    @Operation(summary = "Listar los objetivos de bienestar")
    List<GoalView> list() {
        return goals.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('wellness.manage')")
    @Operation(summary = "Crear un objetivo")
    GoalView create(@Valid @RequestBody CreateGoalRequest body) {
        return goals.create(body.name(), body.slug(), body.icon());
    }

    @PutMapping("/order")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('wellness.manage')")
    @Operation(summary = "Cambiar el orden de los objetivos")
    void reorder(@Valid @RequestBody GoalOrderRequest body) {
        goals.reorder(body.ids());
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('wellness.manage')")
    @Operation(summary = "Editar, activar o desactivar un objetivo")
    GoalView update(@PathVariable UUID id, @Valid @RequestBody UpdateGoalRequest body) {
        return goals.update(id, body.name(), body.slug(), body.icon(), body.active(), body.version());
    }
}
