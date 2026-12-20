import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HomeDesign, BrandColors, MediaImage, LandingSection, SectionType } from 'shared';

const PUBLIC = '/api/v1/public';

export type Availability = 'AVAILABLE' | 'ON_REQUEST' | 'OUT_OF_STOCK';
export type Presentation = 'CAPSULES' | 'POWDER' | 'DRINK' | 'CREAM' | 'OTHER';

export interface Link {
  name: string;
  slug: string;
}

export interface BrandSummary extends Link {
  tagline: string | null;
  logo: MediaImage | null;
  theme: BrandColors & { favicon: MediaImage | null };
}

export type BrandSection = LandingSection;

export interface BrandDetail extends BrandSummary {
  description: string | null;
  /** Solo las visibles, en el orden elegido en el panel. */
  sections: BrandSection[];
  hiddenTypes?: SectionType[];
}

export interface Goal extends Link {
  icon: string;
}

export interface LegalPage {
  title: string;
  slug: string;
  body: string;
  updatedAt: string;
}

export interface ProductCard extends Link {
  brand: Link;
  /** En bolivianos, como texto decimal. */
  price: string;
  currency: string;
  presentation: Presentation;
  netContent: string | null;
  availability: Availability;
  image: MediaImage | null;
  imageAlt: string;
}

export interface ProductDetail extends Link {
  sku: string;
  brand: Link;
  /** De la categoría principal a la del producto. */
  categories: Link[];
  goals: Link[];
  price: string;
  currency: string;
  availability: Availability;
  presentation: Presentation;
  netContent: string | null;
  description: string | null;
  ingredients: string | null;
  directions: string | null;
  warnings: string | null;
  allergens: string | null;
  images: Photo[];
  /** Frase que acompaña al nombre. */
  summary: string | null;
  /** Solo las visibles; las preguntas, al final. */
  sections: LandingSection[];
  related: ProductCard[];
}

export interface Photo {
  image: MediaImage;
  alt: string;
}

export interface BundleItem extends Link {
  brand: Link;
  netContent: string | null;
  quantity: number;
  /** Lo que cuesta suelto. */
  unitPrice: string;
  availability: Availability;
  image: MediaImage | null;
}

export interface Bundle extends Link {
  sku: string;
  description: string | null;
  price: string;
  /** Lo que cuestan sus productos por separado. */
  separatePrice: string;
  currency: string;
  availability: Availability;
  images: Photo[];
  items: BundleItem[];
}

export interface ProductPage {
  items: ProductCard[];
  page: number;
  size: number;
  total: number;
}

export interface CategoryNode extends Link {
  children: CategoryNode[];
}

/** Opciones de los filtros. */
export interface Facets {
  brands: BrandSummary[];
  categories: CategoryNode[];
  goals: Goal[];
}

@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly http = inject(HttpClient);
  private loadedBrands?: Promise<BrandSummary[]>;
  private loadedFacets?: Promise<Facets>;

  products(params: Record<string, string | string[]>): Promise<ProductPage> {
    return this.get<ProductPage>('/products', params);
  }

  /** `null` si no existe, no está publicado o su marca no lo está. */
  product(slug: string): Promise<ProductDetail | null> {
    return this.find<ProductDetail>(`/products/${encodeURIComponent(slug)}`);
  }

  /** Con `brand`, solo los que llevan únicamente productos de esa marca. */
  bundles(brand?: string): Promise<Bundle[]> {
    return this.get<Bundle[]>('/bundles', brand ? { brand } : {});
  }

  /** `null` si no existe, no está publicado o alguno de sus productos no se ve en la tienda. */
  bundle(slug: string): Promise<Bundle | null> {
    return this.find<Bundle>(`/bundles/${encodeURIComponent(slug)}`);
  }

  /** `null` si no existe o no está publicada. */
  brand(slug: string): Promise<BrandDetail | null> {
    return this.find<BrandDetail>(`/brands/${encodeURIComponent(slug)}`);
  }

  /** `null` si no existe o sigue en borrador. */
  page(slug: string): Promise<LegalPage | null> {
    return this.find<LegalPage>(`/pages/${encodeURIComponent(slug)}`);
  }

  /** Destacados de una marca o, sin ella, de toda la tienda. */
  featured(brand?: string): Promise<ProductCard[]> {
    const scope = brand ? `/brands/${encodeURIComponent(brand)}` : '';
    return this.get<ProductCard[]>(`${scope}/featured-products`);
  }

  async newest(size: number, brand?: string): Promise<ProductCard[]> {
    const params: Record<string, string> = { sort: 'NEWEST', size: String(size) };
    const { items } = await this.products(brand ? { ...params, brand } : params);
    return items;
  }

  home(): Promise<HomeDesign> {
    return this.get<HomeDesign>('/home');
  }

  goals(): Promise<Goal[]> {
    return this.get<Goal[]>('/wellness-goals');
  }

  /** Cambian poco: se piden una sola vez por visita. */
  brands(): Promise<BrandSummary[]> {
    this.loadedBrands ??= this.get<BrandSummary[]>('/brands').catch((error: unknown) => {
      this.loadedBrands = undefined;
      throw error;
    });
    return this.loadedBrands;
  }

  /** Cambian poco: se piden una sola vez por visita. */
  facets(): Promise<Facets> {
    this.loadedFacets ??= this.loadFacets().catch((error: unknown) => {
      this.loadedFacets = undefined;
      throw error;
    });
    return this.loadedFacets;
  }

  private async loadFacets(): Promise<Facets> {
    const [brands, categories, goals] = await Promise.all([
      this.brands(),
      this.get<CategoryNode[]>('/categories'),
      this.goals(),
    ]);
    return { brands, categories, goals };
  }

  private async find<T>(path: string): Promise<T | null> {
    try {
      return await this.get<T>(path);
    } catch (error) {
      if (error instanceof HttpErrorResponse && [400, 404].includes(error.status)) {
        return null;
      }
      throw error;
    }
  }

  private get<T>(path: string, params: Record<string, string | string[]> = {}): Promise<T> {
    return firstValueFrom(this.http.get<T>(PUBLIC + path, { params }));
  }
}
