import { BRAND_PRODUCTS, LandingProduct, landingSections } from 'shared';
import { RESPONSE_INIT, inject } from '@angular/core';
import { ActivatedRouteSnapshot, RedirectCommand, ResolveFn, Router } from '@angular/router';
import {
  BrandDetail,
  Bundle,
  CatalogApi,
  Facets,
  ProductCard,
  ProductDetail,
  ProductPage,
} from './catalog-api';
import { parseFilters, toApiParams } from './catalog-filters';

export interface CatalogData {
  products: ProductPage;
  facets: Facets;
}

export type ProductData = { product: ProductDetail | null };
export type BundleData = { bundle: Bundle | null };
export type BrandData = {
  brand: BrandDetail | null;
  products: ProductCard[];
  bundles: Bundle[];
  newest: ProductCard[];
  /** Los elegidos en «Producto protagonista», por la dirección guardada. Falta el que no está publicado. */
  spotlights?: Record<string, LandingProduct>;
};

/** `null` cuando la API no responde. */
export const catalogResolver: ResolveFn<CatalogData | null> = async (route) => {
  const api = inject(CatalogApi);
  try {
    const [products, facets] = await Promise.all([
      api.products(toApiParams(parseFilters(route.queryParamMap))),
      api.facets(),
    ]);
    return { products, facets };
  } catch {
    return null;
  }
};

export const productResolver: ResolveFn<ProductData | null> = async (route) => {
  const api = inject(CatalogApi);
  const toCurrent = currentAddress('/productos');
  const slug = route.paramMap.get('producto') ?? '';
  try {
    const product = await api.product(slug);
    return product && product.slug !== slug ? toCurrent(product.slug) : { product };
  } catch {
    return null;
  }
};

export const bundlesResolver: ResolveFn<Bundle[] | null> = () =>
  inject(CatalogApi)
    .bundles()
    .catch(() => null);

export const bundleResolver: ResolveFn<BundleData | null> = async (route) => {
  const api = inject(CatalogApi);
  const toCurrent = currentAddress('/combos');
  const slug = route.paramMap.get('combo') ?? '';
  try {
    const bundle = await api.bundle(slug);
    return bundle && bundle.slug !== slug ? toCurrent(bundle.slug) : { bundle };
  } catch {
    return null;
  }
};

export const brandResolver: ResolveFn<BrandData | null> = async (route) => {
  const api = inject(CatalogApi);
  const toCurrent = currentAddress('/marcas');
  const slug = route.paramMap.get('marca') ?? '';
  try {
    const brand = await api.brand(slug);
    if (!brand) {
      return { brand, products: [], bundles: [], newest: [] };
    }
    if (brand.slug !== slug) {
      return toCurrent(brand.slug);
    }
    const sections = landingSections(brand);
    const types = new Set(sections.map((section) => section.type));
    const chosen = sections.flatMap(({ type, productSlug }) =>
      type === 'SPOTLIGHT' && productSlug ? [productSlug] : [],
    );
    const showProducts =
      types.has('FEATURED') || sections.some((s) => s.type === 'SPOTLIGHT' && !s.productSlug);
    const [featured, bundles, latest, spotlights] = await Promise.all([
      showProducts ? api.featured(slug) : [],
      types.has('BUNDLES') ? api.bundles(slug) : [],
      types.has('NEWEST') ? api.newest(BRAND_PRODUCTS, slug) : null,
      spotlightProducts(api, chosen),
    ]);
    const products =
      !showProducts || featured.length
        ? featured
        : (latest ?? (await api.newest(BRAND_PRODUCTS, slug)));
    return { brand, products, bundles, newest: latest ?? [], spotlights };
  } catch {
    return null;
  }
};

/** Cada producto se pide por su dirección: puede no estar entre los destacados ni los más nuevos. */
export async function spotlightProducts(
  api: CatalogApi,
  slugs: string[],
): Promise<Record<string, LandingProduct>> {
  const found: Record<string, LandingProduct> = Object.create(null);
  await Promise.all(
    [...new Set(slugs)].map(async (chosen) => {
      const product = await api.product(chosen);
      if (product) {
        const { name, slug, price, netContent, images } = product;
        const image = images[0]?.image ?? null;
        found[chosen] = { name, slug, price, netContent, image, imageAlt: images[0]?.alt ?? '' };
      }
    }),
  );
  return found;
}

/** Marca con la que se viste cada página: `data.brandOf` de su ruta. */
export const brandOfCatalog = (route: ActivatedRouteSnapshot) => {
  const { marca } = parseFilters(route.queryParamMap);
  return marca.length === 1 ? marca[0] : undefined;
};
export const brandOfProduct = (route: ActivatedRouteSnapshot) =>
  (route.data['data'] as ProductData | null)?.product?.brand.slug;
export const brandOfLanding = (route: ActivatedRouteSnapshot) =>
  (route.data['data'] as BrandData | null)?.brand ?? undefined;

/** Dirección antigua: redirección permanente en el servidor; en el navegador, sin dejar historial. */
function currentAddress(base: string): (slug: string) => RedirectCommand {
  const router = inject(Router);
  const response = inject(RESPONSE_INIT, { optional: true });
  return (slug) => {
    if (response) {
      response.status = 301;
    }
    return new RedirectCommand(router.createUrlTree([base, slug]), { replaceUrl: true });
  };
}
