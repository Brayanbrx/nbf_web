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
export type BrandData = { brand: BrandDetail | null; products: ProductCard[]; bundles: Bundle[] };

/** Cuántos productos se enseñan cuando la marca todavía no eligió destacados. */
const BRAND_PRODUCTS = 8;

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
      return { brand, products: [], bundles: [] };
    }
    if (brand.slug !== slug) {
      return toCurrent(brand.slug);
    }
    const [featured, bundles] = await Promise.all([api.featured(slug), api.bundles(slug)]);
    const products = featured.length ? featured : await api.newest(BRAND_PRODUCTS, slug);
    return { brand, products, bundles };
  } catch {
    return null;
  }
};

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
