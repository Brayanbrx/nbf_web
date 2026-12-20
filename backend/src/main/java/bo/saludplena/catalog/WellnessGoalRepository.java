package bo.saludplena.catalog;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

interface WellnessGoalRepository extends JpaRepository<WellnessGoal, UUID> {

    @Query("select g from WellnessGoal g order by g.sortOrder, g.name")
    List<WellnessGoal> findAllSorted();

    @Query("select count(g) > 0 from WellnessGoal g where g.slug = :slug and g.id <> :excludedId")
    boolean existsBySlug(String slug, UUID excludedId);

    @Query("select count(g) > 0 from WellnessGoal g where lower(g.name) = lower(:name) and g.id <> :excludedId")
    boolean existsByName(String name, UUID excludedId);

    @Query("select coalesce(max(g.sortOrder), 0) + 1 from WellnessGoal g")
    int nextSortOrder();

    @Modifying
    @Query("update WellnessGoal g set g.sortOrder = :position where g.id = :id")
    void move(UUID id, int position);
}
