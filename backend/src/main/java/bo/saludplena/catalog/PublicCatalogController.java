package bo.saludplena.catalog;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/public")
@Tag(name = "Catálogo público")
class PublicCatalogController {

    private final CategoryService categories;
    private final WellnessGoalService goals;

    PublicCatalogController(CategoryService categories, WellnessGoalService goals) {
        this.categories = categories;
        this.goals = goals;
    }

    @GetMapping("/categories")
    @Operation(summary = "Árbol de categorías activas")
    List<CategoryService.PublicCategory> categories() {
        return categories.publicTree();
    }

    @GetMapping("/wellness-goals")
    @Operation(summary = "Objetivos de bienestar activos")
    List<WellnessGoalService.PublicGoal> goals() {
        return goals.publicList();
    }
}
