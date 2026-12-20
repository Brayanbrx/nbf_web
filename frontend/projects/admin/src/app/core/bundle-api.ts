import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ADMIN } from './api';
import { MediaAsset } from './catalog-api';
import { Availability, ProductStatus } from './product-api';

export const BUNDLES = `${ADMIN}/bundles`;

export interface BundleSummary {
  id: string;
  name: string;
  slug: string;
  sku: string;
  status: ProductStatus;
  price: string | null;
  availability: Availability;
  /** Publicado y con todos sus productos a la vista en la tienda. */
  visible: boolean;
  products: number;
  image: MediaAsset | null;
}

/** Producto de un combo. Los precios son en bolivianos. */
export interface BundleProduct {
  productId: string;
  name: string;
  sku: string;
  brandName: string;
  status: ProductStatus;
  availability: Availability;
  price: string | null;
  visible: boolean;
}

export type PricingMode = 'SUM_OF_ITEMS' | 'FIXED_PRICE';

export interface Bundle {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string | null;
  status: ProductStatus;
  wasPublished: boolean;
  pricingMode: PricingMode;
  fixedPrice: string | null;
  /** Suma de sus productos; `null` si a alguno le falta el precio. */
  separatePrice: string | null;
  /** El que se cobra. */
  price: string | null;
  availability: Availability;
  visible: boolean;
  items: (BundleProduct & { quantity: number })[];
  images: { image: MediaAsset; alt: string | null }[];
  version: number;
}

export interface BundleData {
  name: string;
  slug: string;
  sku: string;
  description: string;
  items: { productId: string; quantity: number }[];
  images: { imageId: string; alt: string }[];
}

@Injectable({ providedIn: 'root' })
export class BundleApi {
  private readonly http = inject(HttpClient);

  create(body: { name: string; slug: string; sku: string }) {
    return firstValueFrom(this.http.post<Bundle>(BUNDLES, body));
  }

  update({ id, version }: Bundle, body: BundleData) {
    return firstValueFrom(this.http.put<Bundle>(`${BUNDLES}/${id}`, { ...body, version }));
  }

  changePrice({ id, version }: Bundle, pricingMode: PricingMode, fixedPrice: string | null) {
    return firstValueFrom(
      this.http.patch<Bundle>(`${BUNDLES}/${id}/price`, { pricingMode, fixedPrice, version }),
    );
  }

  changeStatus({ id, version }: Bundle, action: string) {
    return firstValueFrom(this.http.post<Bundle>(`${BUNDLES}/${id}/${action}`, { version }));
  }
}
