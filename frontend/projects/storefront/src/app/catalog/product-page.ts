import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { fallbackUrl, formatBs } from 'shared';
import { PageSeo, Seo, pageSeo } from '../core/seo';
import { Unavailable } from '../layout/unavailable';
import { BuyBox } from '../order/buy-box';
import { NotFoundPage } from '../pages/not-found/not-found-page';
import { AvailabilityLabel } from './availability-label';
import { ProductDetail } from './catalog-api';
import { PRESENTATIONS, labelOf } from './catalog-filters';
import { ProductData } from './catalog.resolvers';
import { SCHEMA_AVAILABILITY, summary } from './offer-seo';
import { PhotoGallery } from './photo-gallery';
import { ProductGrid } from './product-grid';

@Component({
  selector: 'sp-product-page',
  imports: [
    RouterLink,
    AvailabilityLabel,
    BuyBox,
    NotFoundPage,
    PhotoGallery,
    ProductGrid,
    Unavailable,
  ],
  template: `
    @if (product(); as product) {
      <div class="wrap pt-6 pb-14 sm:pt-8 sm:pb-20">
        <nav aria-label="Ruta de navegación" class="text-sm text-ink-muted">
          <ol class="flex flex-wrap items-center gap-x-2">
            <li><a routerLink="/productos" class="btn-link">Productos</a></li>
            @for (category of product.categories; track category.slug) {
              <li class="flex items-center gap-x-2">
                <span aria-hidden="true">›</span>
                <a
                  routerLink="/productos"
                  [queryParams]="{ categoria: category.slug }"
                  class="btn-link"
                  >{{ category.name }}</a
                >
              </li>
            }
          </ol>
        </nav>

        <div class="mt-2 grid gap-8 lg:grid-cols-2 lg:gap-12">
          <sp-photo-gallery [photos]="product.images" />

          <div class="min-w-0">
            <a
              routerLink="/productos"
              [queryParams]="{ marca: product.brand.slug }"
              class="btn-link"
              >{{ product.brand.name }}</a
            >
            <h1 class="mt-1 text-headline font-bold break-words">{{ product.name }}</h1>
            @if (product.netContent) {
              <p class="mt-1 text-ink-muted">{{ product.netContent }}</p>
            }
            <p class="mt-5 text-3xl font-bold text-primary" data-testid="price">
              {{ bs(product.price) }}
            </p>
            <p class="mt-1"><sp-availability [value]="product.availability" /></p>
            @if (product.availability === 'OUT_OF_STOCK') {
              <p class="alert alert-info mt-4">
                Por ahora no se puede pedir.
                <a
                  routerLink="/productos"
                  [queryParams]="{ marca: product.brand.slug }"
                  class="link"
                  >Ver otros productos de {{ product.brand.name }}</a
                >
              </p>
            } @else {
              <sp-buy-box class="mt-5" [product]="product" />
            }

            <dl class="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-ink/10 pt-6">
              <dt class="text-ink-muted">Presentación</dt>
              <dd>{{ presentation(product) }}</dd>
              <dt class="text-ink-muted">Código</dt>
              <dd class="break-all">{{ product.sku }}</dd>
            </dl>
            @if (product.goals.length) {
              <h2 class="mt-6 text-sm text-ink-muted">Objetivos de bienestar</h2>
              <ul class="mt-2 flex flex-wrap gap-2">
                @for (goal of product.goals; track goal.slug) {
                  <li>
                    <a
                      routerLink="/productos"
                      [queryParams]="{ objetivo: goal.slug }"
                      class="inline-flex min-h-11 items-center rounded-full bg-primary-soft px-4 text-sm hover:underline"
                      >{{ goal.name }}</a
                    >
                  </li>
                }
              </ul>
            }
          </div>
        </div>

        @if (texts().length) {
          <div class="mt-10 max-w-3xl space-y-8">
            @for (text of texts(); track text.heading) {
              <section>
                <h2 class="text-xl font-semibold">{{ text.heading }}</h2>
                <p class="mt-2 break-words whitespace-pre-line">{{ text.body }}</p>
              </section>
            }
          </div>
        }

        @if (product.related.length) {
          <section class="mt-12 border-t border-ink/10 pt-8" aria-labelledby="relacionados">
            <h2 id="relacionados" class="mb-6 text-title font-bold">Productos relacionados</h2>
            <sp-product-grid [products]="product.related" />
          </section>
        }
      </div>
    } @else if (data()) {
      <sp-not-found-page />
    } @else {
      <div class="wrap py-10"><sp-unavailable /></div>
    }
  `,
})
export class ProductPage {
  /** Lo entrega el resolver: `null` si la API no respondió; sin producto si no existe. */
  readonly data = input.required<ProductData | null>();

  protected readonly bs = formatBs;
  protected readonly product = computed(() => this.data()?.product ?? null);
  protected readonly texts = computed(() => {
    const product = this.product();
    return [
      { heading: 'Descripción', body: product?.description },
      { heading: 'Ingredientes', body: product?.ingredients },
      { heading: 'Modo de uso', body: product?.directions },
      { heading: 'Advertencias', body: product?.warnings },
      { heading: 'Alérgenos', body: product?.allergens },
    ].filter((text) => text.body);
  });
  private readonly seo = inject(Seo);

  constructor() {
    pageSeo(() => {
      const product = this.product();
      return product
        ? this.describe(product)
        : { title: this.data() ? 'Página no encontrada' : 'Página no disponible' };
    });
  }

  protected presentation(product: ProductDetail): string {
    return labelOf(PRESENTATIONS, product.presentation);
  }

  private describe(product: ProductDetail): PageSeo {
    const path = `/productos/${product.slug}`;
    const images = product.images.map(({ image }) => this.seo.absolute(fallbackUrl(image)));
    const offer = {
      '@type': 'Offer',
      url: this.seo.absolute(path),
      price: product.price,
      priceCurrency: product.currency,
      availability: SCHEMA_AVAILABILITY[product.availability],
    };
    return {
      title: `${product.name} | ${product.brand.name}`,
      description:
        summary(product.description) ??
        `${product.name} de ${product.brand.name}: precio en bolivianos, presentación y disponibilidad.`,
      path,
      type: 'product',
      image: images.length ? { url: images[0], alt: product.images[0].alt } : undefined,
      price: { amount: product.price, currency: product.currency },
      structuredData: [
        {
          '@type': 'Product',
          name: product.name,
          sku: product.sku,
          brand: { '@type': 'Brand', name: product.brand.name },
          image: images,
          description: product.description ?? undefined,
          category: product.categories.map((category) => category.name).join(' > ') || undefined,
          offers: offer,
        },
        this.seo.breadcrumb([
          { name: 'Productos', path: '/productos' },
          { name: product.name, path },
        ]),
      ],
    };
  }
}
