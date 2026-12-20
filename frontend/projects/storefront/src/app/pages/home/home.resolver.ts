import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { HomeDesign, LandingProduct } from 'shared';
import { Bundle, CatalogApi, Goal, ProductCard } from '../../catalog/catalog-api';
import { spotlightProducts } from '../../catalog/catalog.resolvers';

export interface HomeData {
  design: HomeDesign | null;
  spotlights: Record<string, LandingProduct>;
  goals: Goal[];
  featured: ProductCard[];
  newest: ProductCard[];
  bundles: Bundle[];
}

const PRODUCTS = 8;
const BUNDLES = 4;

/** Si la API no responde, la portada se muestra igual, sin productos. */
export const homeResolver: ResolveFn<HomeData> = async () => {
  const api = inject(CatalogApi);
  const [design, goals, featured, newest, bundles] = await Promise.all([
    api.home().catch(() => null),
    api.goals().catch(() => []),
    api.featured().catch(() => []),
    api.newest(PRODUCTS).catch(() => []),
    api.bundles().catch(() => []),
  ]);
  const chosen =
    design?.sections.flatMap((s) =>
      s.type === 'SPOTLIGHT' && s.productSlug ? [s.productSlug] : [],
    ) ?? [];
  const spotlights = await spotlightProducts(api, chosen).catch(() => ({}));
  return { design, goals, featured, newest, bundles: bundles.slice(0, BUNDLES), spotlights };
};
