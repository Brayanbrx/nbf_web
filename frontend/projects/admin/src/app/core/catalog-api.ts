import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { BrandFont, BrandRadius, MediaImage, SectionBackground, SectionType } from 'shared';
import { ADMIN } from './api';

/** Imágenes públicas. El QR de cobro se sube aparte, desde los ajustes de pedidos. */
export type MediaPurpose = 'LOGO' | 'FAVICON' | 'BANNER_DESKTOP' | 'BANNER_MOBILE' | 'PRODUCT';

export interface MediaAsset {
  id: string;
  purpose: MediaPurpose | 'QR';
  originalName: string;
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: string;
  /** Nulo en los archivos privados. */
  image: MediaImage | null;
}

/** Los mínimos los comprueba la API (MediaPurpose). */
export const MEDIA_PURPOSES: { value: MediaPurpose; label: string; hint: string }[] = [
  {
    value: 'LOGO',
    label: 'Logos',
    hint: 'PNG o WebP con fondo transparente. Mínimo 160 × 40 px; ideal 640 px de ancho.',
  },
  {
    value: 'FAVICON',
    label: 'Íconos de pestaña',
    hint: 'Cuadrado. Mínimo 64 × 64 px; ideal 180 × 180 px.',
  },
  {
    value: 'BANNER_DESKTOP',
    label: 'Banners para computadora',
    hint: 'Horizontal. Mínimo 1200 × 400 px; ideal 1920 × 960 px.',
  },
  {
    value: 'BANNER_MOBILE',
    label: 'Banners para celular',
    hint: 'Vertical. Mínimo 600 × 400 px; ideal 1080 × 1350 px.',
  },
  {
    value: 'PRODUCT',
    label: 'Fotos de productos',
    hint: 'Mínimo 600 × 600 px; ideal 1280 px de ancho.',
  },
];

export type BrandStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type Currency = 'BOB' | 'USD';
export type { SectionType } from 'shared';

export const BRAND_STATUS: Record<BrandStatus, string> = {
  DRAFT: 'Borrador',
  PUBLISHED: 'Publicada',
  ARCHIVED: 'Archivada',
};

export interface BrandSummary {
  id: string;
  name: string;
  slug: string;
  status: BrandStatus;
  logo: MediaAsset | null;
  priceCurrency: Currency;
  exchangeRate: string;
}

export interface ThemeCheck {
  code: string;
  message: string;
}

export interface ThemeColors {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
}

export interface ThemeValues extends ThemeColors {
  font: BrandFont;
  radius: BrandRadius;
}

export interface BrandTheme extends ThemeValues {
  favicon: MediaAsset | null;
  checks: ThemeCheck[];
}

export interface Faq {
  question: string;
  answer: string;
}

/** Sección de la página de una marca o de un producto: cada una usa solo parte de los campos. */
export interface PageSection {
  type: SectionType;
  title: string | null;
  body: string | null;
  buttonLabel: string | null;
  imageAlt: string | null;
  desktopImage: MediaAsset | null;
  mobileImage?: MediaAsset | null;
  items: Faq[];
  enabled: boolean;
  videoUrl: string | null;
  productSlug?: string | null;
  background?: SectionBackground | null;
  imageRight?: boolean;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  status: BrandStatus;
  wasPublished: boolean;
  logo: MediaAsset | null;
  priceCurrency: Currency;
  exchangeRate: string;
  exchangeRateUpdatedAt: string;
  theme: BrandTheme;
  sections: PageSection[];
  version: number;
}

export interface PriceChange {
  productId: string;
  name: string;
  sku: string;
  basePrice: string;
  currentPrice: string;
  newPrice: string;
}

export interface RatePreview {
  currentRate: string;
  newRate: string;
  variationPercent: string;
  requiresConfirmation: boolean;
  products: PriceChange[];
  /** Sin cotización aceptada. El cambio no los toca. */
  pendingOrders: { reference: string; status: string; createdAt: string }[];
}

export interface RateChange {
  oldRate: string;
  newRate: string;
  reason: string | null;
  productsAffected: number;
  changedBy: string;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  active: boolean;
  version: number;
}

export interface WellnessGoal {
  id: string;
  name: string;
  slug: string;
  icon: string;
  active: boolean;
  version: number;
}

type CategoryData = Pick<Category, 'name' | 'slug' | 'parentId'>;
type GoalData = Pick<WellnessGoal, 'name' | 'slug' | 'icon'>;

/** Mutaciones de marcas, categorías, objetivos e imágenes. */
@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly http = inject(HttpClient);

  uploadImage(purpose: MediaPurpose | 'QR', file: File) {
    const body = new FormData();
    body.append('purpose', purpose);
    body.append('file', file);
    return firstValueFrom(this.http.post<MediaAsset>(`${ADMIN}/media`, body));
  }

  deleteImage(asset: MediaAsset) {
    return firstValueFrom(this.http.delete(`${ADMIN}/media/${asset.id}`));
  }

  createBrand(body: {
    name: string;
    slug: string;
    priceCurrency: string;
    exchangeRate: string | null;
  }) {
    return firstValueFrom(this.http.post<Brand>(`${ADMIN}/brands`, body));
  }

  updateBrand(
    brand: Brand,
    body: {
      name: string;
      slug: string;
      tagline: string;
      description: string;
      logoId: string | null;
    },
  ) {
    return this.putBrand(brand, '', body);
  }

  updateTheme(brand: Brand, theme: ThemeValues & { faviconId: string | null }) {
    return this.putBrand(brand, '/theme', { theme });
  }

  updateSections(brand: Brand, sections: object[]) {
    return this.putBrand(brand, '/sections', { sections });
  }

  changeBrandStatus(brand: Brand, action: 'publish' | 'unpublish' | 'archive' | 'restore') {
    return firstValueFrom(
      this.http.post<Brand>(`${ADMIN}/brands/${brand.id}/${action}`, { version: brand.version }),
    );
  }

  previewRate(brand: Brand, exchangeRate: string) {
    return firstValueFrom(
      this.http.post<RatePreview>(`${ADMIN}/brands/${brand.id}/exchange-rate/preview`, {
        exchangeRate,
      }),
    );
  }

  changeRate(
    brand: Brand,
    body: { exchangeRate: string; reason: string; confirmLargeChange: boolean },
  ) {
    return this.putBrand(brand, '/exchange-rate', body);
  }

  orderBrands(ids: string[]) {
    return firstValueFrom(this.http.put(`${ADMIN}/brands/order`, { ids }));
  }

  createCategory(body: CategoryData) {
    return firstValueFrom(this.http.post<Category>(`${ADMIN}/categories`, body));
  }

  updateCategory(category: Category, body: CategoryData & { active: boolean }) {
    return firstValueFrom(
      this.http.put<Category>(`${ADMIN}/categories/${category.id}`, {
        ...body,
        version: category.version,
      }),
    );
  }

  orderCategories(parentId: string | null, ids: string[]) {
    return firstValueFrom(this.http.put(`${ADMIN}/categories/order`, { parentId, ids }));
  }

  createGoal(body: GoalData) {
    return firstValueFrom(this.http.post<WellnessGoal>(`${ADMIN}/wellness-goals`, body));
  }

  updateGoal(goal: WellnessGoal, body: GoalData & { active: boolean }) {
    return firstValueFrom(
      this.http.put<WellnessGoal>(`${ADMIN}/wellness-goals/${goal.id}`, {
        ...body,
        version: goal.version,
      }),
    );
  }

  orderGoals(ids: string[]) {
    return firstValueFrom(this.http.put(`${ADMIN}/wellness-goals/order`, { ids }));
  }

  private putBrand(brand: Brand, path: string, body: object) {
    return firstValueFrom(
      this.http.put<Brand>(`${ADMIN}/brands/${brand.id}${path}`, {
        ...body,
        version: brand.version,
      }),
    );
  }
}
