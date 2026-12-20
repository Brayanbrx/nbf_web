import { Category } from '../../core/catalog-api';

export interface CategoryRow {
  category: Category;
  depth: number;
  /** Posición entre sus hermanas. */
  index: number;
  siblings: Category[];
}

/** Aplana el árbol en el orden en que se muestra: cada categoría seguida de sus subcategorías. */
export function toRows(
  categories: Category[],
  parentId: string | null = null,
  depth = 0,
): CategoryRow[] {
  const siblings = categories.filter((category) => category.parentId === parentId);
  return siblings.flatMap((category, index) => [
    { category, depth, index, siblings },
    ...toRows(categories, category.id, depth + 1),
  ]);
}

/** Posibles categorías superiores: activas, con sitio debajo y fuera de la rama que se edita. */
export function parentOptions(categories: Category[], editing: Category | null) {
  const branch = new Set<string>();
  const options: { value: string; label: string }[] = [];
  const path: string[] = [];
  for (const { category, depth } of toRows(categories)) {
    path.length = depth;
    path.push(category.name);
    if (
      category.id === editing?.id ||
      (category.parentId !== null && branch.has(category.parentId))
    ) {
      branch.add(category.id);
    } else if (category.active && depth < 2) {
      options.push({ value: category.id, label: path.join(' › ') });
    }
  }
  return options;
}
