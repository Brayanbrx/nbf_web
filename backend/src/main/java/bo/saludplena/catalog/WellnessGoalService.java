package bo.saludplena.catalog;

import bo.saludplena.audit.AuditService;
import bo.saludplena.shared.web.ApiException;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class WellnessGoalService {

    record GoalView(UUID id, String name, String slug, WellnessGoal.Icon icon, boolean active, int version) {

        static GoalView of(WellnessGoal g) {
            return new GoalView(g.id(), g.name(), g.slug(), g.icon(), g.active(), g.version());
        }
    }

    record PublicGoal(String name, String slug, WellnessGoal.Icon icon) {
    }

    private static final UUID NONE = new UUID(0, 0);

    private final WellnessGoalRepository goals;
    private final AuditService audit;

    WellnessGoalService(WellnessGoalRepository goals, AuditService audit) {
        this.goals = goals;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<GoalView> list() {
        return goals.findAllSorted().stream().map(GoalView::of).toList();
    }

    @Transactional(readOnly = true)
    public List<PublicGoal> publicList() {
        return goals.findAllSorted().stream().filter(WellnessGoal::active)
                .map(g -> new PublicGoal(g.name(), g.slug(), g.icon())).toList();
    }

    @Transactional
    public GoalView create(String name, String slug, WellnessGoal.Icon icon) {
        requireFree(name.strip(), slug, NONE);
        WellnessGoal goal = goals.saveAndFlush(new WellnessGoal(name.strip(), slug, icon, goals.nextSortOrder()));
        audit.record("wellness_goal.created", "wellness_goal", goal.id(), Map.of("name", goal.name()));
        return GoalView.of(goal);
    }

    @Transactional
    public GoalView update(UUID id, String name, String slug, WellnessGoal.Icon icon, boolean active, int version) {
        WellnessGoal goal = goals.findById(id).orElseThrow(ApiException::notFound);
        if (goal.version() != version) {
            throw ApiException.staleVersion();
        }
        requireFree(name.strip(), slug, id);
        Map<String, Object> changes = Map.of(
                "name", Map.of("before", goal.name(), "after", name.strip()),
                "active", Map.of("before", goal.active(), "after", active));
        goal.edit(name.strip(), slug, icon, active);
        goals.flush();
        audit.record("wellness_goal.updated", "wellness_goal", id, changes);
        return GoalView.of(goal);
    }

    @Transactional
    public void reorder(List<UUID> ids) {
        List<UUID> current = goals.findAllSorted().stream().map(WellnessGoal::id).toList();
        if (ids.size() != current.size() || !new HashSet<>(ids).equals(new HashSet<>(current))) {
            throw ApiException.staleVersion();
        }
        for (int i = 0; i < ids.size(); i++) {
            goals.move(ids.get(i), i + 1);
        }
        audit.record("wellness_goal.reordered", "wellness_goal", "all", Map.of());
    }

    private void requireFree(String name, String slug, UUID id) {
        if (goals.existsByName(name, id)) {
            throw ApiException.invalidField("name", "Ya existe un objetivo con ese nombre.");
        }
        if (goals.existsBySlug(slug, id)) {
            throw ApiException.invalidField("slug", "Esa dirección ya se usa en otro objetivo.");
        }
    }
}
