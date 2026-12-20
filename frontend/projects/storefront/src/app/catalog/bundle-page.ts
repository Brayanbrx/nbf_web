import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Picture, fallbackUrl, formatBs } from 'shared';
import { PageSeo, Seo, pageSeo } from '../core/seo';
import { Unavailable } from '../layout/unavailable';
import { BuyBox } from '../order/buy-box';
import { NotFoundPage } from '../pages/not-found/not-found-page';
import { AvailabilityLabel } from './availability-label';
import { BundlePrice } from './bundle-price';
import { Bundle } from './catalog-api';
import { BundleData } from './catalog.resolvers';
import { SCHEMA_AVAILABILITY, summary } from './offer-seo';
import { PhotoGallery } from './photo-gallery';

@Component({
  selector: 'sp-bundle-page',
  imports: [
    AvailabilityLabel,
    BundlePrice,
    BuyBox,
    NotFoundPage,
    PhotoGallery,
    Picture,
    RouterLink,
    Unavailable,
  ],
  template: `
    @if (bundle(); as bundle) {
      <div class="wrap pt-6 pb-14 sm:pt-8 sm:pb-20">
        <nav aria-label="Ruta de navegación" class="text-sm text-ink-muted">
          <a routerLink="/combos" class="btn-link">Combos</a>
        </nav>

        <div class="mt-2 grid gap-8 lg:grid-cols-2 lg:gap-12">
          <sp-photo-gallery [photos]="bundle.images" />

          <div class="min-w-0">
            <h1 class="text-headline font-bold break-words">{{ bundle.name }}</h1>
            <sp-bundle-price class="mt-5" [bundle]="bundle" [large]="true" />
            <p class="mt-1"><sp-availability [value]="bundle.availability" /></p>
            @if (bundle.availability === 'OUT_OF_STOCK') {
              <p class="alert alert-info mt-4">
                {{ soldOut() }} Por ahora no se puede pedir este combo.
                <a routerLink="/combos" class="link">Ver otros combos</a>
              </p>
            } @else {
              <sp-buy-box class="mt-5" [product]="bundle" [bundle]="true" />
            }

            <section class="mt-6 border-t border-ink/10 pt-6" aria-labelledby="lleva">
              <h2 id="lleva" class="text-xl font-semibold">Qué lleva</h2>
              <ul class="mt-2 divide-y divide-ink/10">
                @for (item of bundle.items; track item.slug) {
                  <li class="flex items-center gap-4 py-3">
                    <div
                      class="relative size-16 shrink-0 rounded-brand bg-white ring-1 ring-ink/10"
                    >
                      @if (item.image; as image) {
                        <sps-picture
                          class="absolute inset-1"
                          imageClass="size-full object-contain"
                          sizes="4rem"
                          alt=""
                          [image]="image"
                        />
                      }
                    </div>
                    <div class="min-w-0 grow">
                      <p class="break-words">
                        {{ item.quantity }} ×
                        <a [routerLink]="['/productos', item.slug]" class="link font-medium">{{
                          item.name
                        }}</a>
                      </p>
                      <p class="text-sm text-ink-muted">
                        {{ item.brand.name }}
                        @if (item.netContent) {
                          <span> ({{ item.netContent }})</span>
                        }
                      </p>
                      @if (item.availability !== 'AVAILABLE') {
                        <sp-availability [value]="item.availability" />
                      }
                    </div>
                    <p class="shrink-0 text-right text-sm text-ink-muted">
                      {{ bs(item.unitPrice) }} c/u
                    </p>
                  </li>
                }
              </ul>
              <p class="mt-3 text-sm text-ink-muted">Código: {{ bundle.sku }}</p>
            </section>
          </div>
        </div>

        @if (bundle.description) {
          <section class="mt-10 max-w-3xl">
            <h2 class="text-xl font-semibold">Descripción</h2>
            <p class="mt-2 break-words whitespace-pre-line">{{ bundle.description }}</p>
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
export class BundlePage {
  /** Lo entrega el resolver: `null` si la API no respondió; sin combo si no está a la venta. */
  readonly data = input.required<BundleData | null>();
  protected readonly bs = formatBs;
  protected readonly bundle = computed(() => this.data()?.bundle ?? null);
  protected readonly soldOut = computed(() => {
    const names = this.bundle()
      ?.items.filter((item) => item.availability === 'OUT_OF_STOCK')
      .map((item) => `«${item.name}»`);
    return names?.length === 1
      ? `${names[0]} está agotado.`
      : `${names?.join(', ')} están agotados.`;
  });
  private readonly seo = inject(Seo);

  constructor() {
    pageSeo(() => {
      const bundle = this.bundle();
      return bundle
        ? this.describe(bundle)
        : { title: this.data() ? 'Página no encontrada' : 'Página no disponible' };
    });
  }

  private describe(bundle: Bundle): PageSeo {
    const path = `/combos/${bundle.slug}`;
    const images = bundle.images.map(({ image }) => this.seo.absolute(fallbackUrl(image)));
    const content = bundle.items.map((item) => `${item.quantity} × ${item.name}`).join(', ');
    return {
      title: bundle.name,
      description: summary(bundle.description) ?? summary(`${bundle.name} lleva ${content}.`),
      path,
      type: 'product',
      image: images.length ? { url: images[0], alt: bundle.images[0].alt } : undefined,
      price: { amount: bundle.price, currency: bundle.currency },
      structuredData: [
        {
          '@type': 'Product',
          name: bundle.name,
          sku: bundle.sku,
          image: images,
          description: bundle.description ?? content,
          offers: {
            '@type': 'Offer',
            url: this.seo.absolute(path),
            price: bundle.price,
            priceCurrency: bundle.currency,
            availability: SCHEMA_AVAILABILITY[bundle.availability],
          },
        },
        this.seo.breadcrumb([
          { name: 'Combos', path: '/combos' },
          { name: bundle.name, path },
        ]),
      ],
    };
  }
}
