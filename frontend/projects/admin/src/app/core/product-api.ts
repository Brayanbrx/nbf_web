import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ADMIN } from './api';
import {
  BrandStatus,
  Category,
  Currency,
  MediaAsset,
  PageSection,
  WellnessGoal,
} from './catalog-api';

export type ProductStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type Availability = 'AVAILABLE' | 'ON_REQUEST' | 'OUT_OF_STOCK';
export type Presentation = 'CAPSULES' | 'POWDER' | 'DRINK' | 'CREAM' | 'OTHER';

export const PRODUCT_STATUS: Record<ProductStatus, string> = {
  DRAFT: 'Borrador',
  PUBLISHED: 'Publicado',
  ARCHIVED: 'Archivado',
};

export const AVAILABILITY: Record<Availability, string> = {
  AVAILABLE: 'Disponible',
  ON_REQUEST: 'A pedido',
  OUT_OF_STOCK: 'Agotado',
};

export const PRESENTATION: Record<Presentation, string> = {
  CAPSULES: 'Cápsulas',
  POWDER: 'Polvo',
  DRINK: 'Bebida',
  CREAM: 'Crema',
  OTHER: 'Otra',
};

export const toOptions = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  sku: string;
  brandName: string;
  status: ProductStatus;
  availability: Availability;
  priceCurrency: Currency;
  basePrice: string | null;
  price: string | null;
  image: MediaAsset | null;
}

export interface BrandOption {
  id: string;
  name: string;
  slug: string;
  status: BrandStatus;
  priceCurrency: Currency;
  exchangeRate: string;
}

export interface ProductOptions {
  brands: BrandOption[];
  categories: Category[];
  goals: WellnessGoal[];
}

export interface ProductTexts {
  netContent: string | null;
  description: string | null;
  ingredients: string | null;
  directions: string | null;
  warnings: string | null;
  allergens: string | null;
}

export interface Product extends ProductTexts {
  id: string;
  brand: BrandOption;
  name: string;
  slug: string;
  sku: string;
  categoryId: string | null;
  presentation: Presentation;
  availability: Availability;
  goalIds: string[];
  images: { image: MediaAsset; alt: string | null }[];
  status: ProductStatus;
  wasPublished: boolean;
  /** En la moneda de la marca. */
  basePrice: string | null;
  /** En bolivianos; lo calcula el servidor. */
  price: string | null;
  /** Frase que acompaña al nombre en la ficha. */
  summary: string | null;
  sections: PageSection[];
  version: number;
}

export interface ProductData extends ProductTexts {
  name: string;
  slug: string;
  sku: string;
  categoryId: string | null;
  presentation: string;
  availability: string;
  goalIds: string[];
  images: { imageId: string; alt: string }[];
}

@Injectable({ providedIn: 'root' })
export class ProductApi {
  private readonly http = inject(HttpClient);

  create(body: {
    brandId: string;
    name: string;
    slug: string;
    sku: string;
    basePrice: string | null;
  }) {
    return firstValueFrom(this.http.post<Product>(`${ADMIN}/products`, body));
  }

  update(product: Product, body: ProductData) {
    return firstValueFrom(
      this.http.put<Product>(this.url(product), { ...body, version: product.version }),
    );
  }

  updatePage(product: Product, summary: string, sections: object[]) {
    return firstValueFrom(
      this.http.put<Product>(`${this.url(product)}/page`, {
        summary,
        sections,
        version: product.version,
      }),
    );
  }

  changePrice(product: Product, basePrice: string) {
    return firstValueFrom(
      this.http.patch<Product>(`${this.url(product)}/price`, {
        basePrice,
        version: product.version,
      }),
    );
  }

  changeStatus(product: Product, action: string) {
    return firstValueFrom(
      this.http.post<Product>(`${this.url(product)}/${action}`, { version: product.version }),
    );
  }

  setFeatured(brandId: string, productIds: string[]) {
    return firstValueFrom(
      this.http.put<ProductSummary[]>(`${ADMIN}/brands/${brandId}/featured-products`, {
        productIds,
      }),
    );
  }

  private url(product: Product): string {
    return `${ADMIN}/products/${product.id}`;
  }
}
