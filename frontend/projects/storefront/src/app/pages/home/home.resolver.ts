import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { Bundle, CatalogApi, Goal, ProductCard } from '../../catalog/catalog-api';

export interface HomeData {
  goals: Goal[];
  featured: ProductCard[];
  newest: ProductCard[];
  bundles: Bundle[];
}

const PRODUCTS = 8;
const BUNDLES = 4;

/** Si la API no responde, la portada se muestra igual, sin productos. */
export const homeResolver: ResolveFn<HomeData | null> = async () => {
  const api = inject(CatalogApi);
  try {
    const [goals, featured, newest, bundles] = await Promise.all([
      api.goals(),
      api.featured(),
      api.newest(PRODUCTS),
      api.bundles(),
    ]);
    return { goals, featured, newest, bundles: bundles.slice(0, BUNDLES) };
  } catch {
    return null;
  }
};
