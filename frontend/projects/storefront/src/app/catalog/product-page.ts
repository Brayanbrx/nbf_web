import { Component, computed, inject, input, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LandingBlock, Picture, PlainText, fallbackUrl, formatBs, youtubeVideo } from 'shared';
import { PageSeo, Seo, pageSeo } from '../core/seo';
import { Site, whatsappUrl } from '../core/site';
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
    LandingBlock,
    NotFoundPage,
    PhotoGallery,
    Picture,
    PlainText,
    ProductGrid,
    Unavailable,
  ],
  template: `
    @if (product(); as product) {
      <div class="wrap pt-6 pb-10 sm:pt-8 sm:pb-14">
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

        <div class="mt-2 grid gap-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-12">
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
            @if (product.summary) {
              <p class="mt-3 max-w-[52ch] text-lg text-pretty break-words" data-testid="summary">
                {{ product.summary }}
              </p>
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
              <ul class="space-y-2">
                @for (promise of promises(); track promise) {
                  <li class="flex gap-2">
                    <svg
                      viewBox="0 0 24 24"
                      class="mt-0.5 size-5 shrink-0 text-primary"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m4 12.5 5 5L20 6.5" />
                    </svg>
                    {{ promise }}
                  </li>
                }
              </ul>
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
      </div>

      <!-- El margen evita que la barra de compra tape lo que recibe el foco. -->
      <div class="[&_:focus-visible]:scroll-mb-24">
        @if (product.description; as description) {
          <div class="wrap">
            <section class="fact" aria-labelledby="descripcion">
              <h2 id="descripcion" class="text-title font-bold text-primary">Descripción</h2>
              <sps-plain-text
                class="break-words [&>p:first-child]:text-xl [&>p:first-child]:text-pretty"
                [text]="description"
              />
            </section>
          </div>
        }
        @for (section of sections(); track $index) {
          <sps-landing-block
            [block]="section"
            [name]="product.name"
            [slug]="product.brand.slug"
            [contact]="contact()"
          />
        }
        @if (facts().length) {
          <div class="wrap py-6">
            @for (fact of facts(); track fact.heading) {
              <section class="fact">
                <h2 class="text-xl font-semibold">{{ fact.heading }}</h2>
                <sps-plain-text class="break-words" [text]="fact.body" />
              </section>
            }
          </div>
        }
        @if (questions(); as block) {
          <sps-landing-block [block]="block" [name]="product.name" [slug]="product.brand.slug" />
        }
        @if (product.related.length) {
          <section class="wrap pt-6 pb-14 sm:pb-20" aria-labelledby="relacionados">
            <h2
              id="relacionados"
              class="mb-6 border-t border-ink/15 pt-8 text-title font-bold text-primary"
            >
              Productos relacionados
            </h2>
            <sp-product-grid [products]="product.related" />
          </section>
        }
        @if (box(); as box) {
          <aside
            aria-label="Compra rápida"
            class="quick-buy sticky bottom-0 z-10 border-t border-ink/15 bg-surface pb-[env(safe-area-inset-bottom)]"
          >
            <div class="wrap flex items-center gap-3 py-2.5">
              @if (product.images[0]; as photo) {
                <sps-picture
                  class="size-12 shrink-0 rounded-brand bg-white p-1 max-sm:hidden"
                  imageClass="size-full object-contain"
                  sizes="3rem"
                  alt=""
                  [image]="photo.image"
                />
              }
              <div class="min-w-0 grow leading-snug">
                <p class="truncate font-semibold">{{ product.name }}</p>
                @if (box.result(); as result) {
                  <p class="text-sm">
                    {{ result }} <a routerLink="/carrito" class="link">Ver carrito</a>
                  </p>
                } @else {
                  <p class="font-bold text-primary">{{ bs(product.price) }}</p>
                }
              </div>
              <button type="button" class="btn btn-primary shrink-0" (click)="box.add(1)">
                <span>Agregar<span class="max-sm:sr-only"> al carrito</span></span>
              </button>
            </div>
          </aside>
        }
      </div>
    } @else if (data()) {
      <sp-not-found-page />
    } @else {
      <div class="wrap py-10"><sp-unavailable /></div>
    }
  `,
  styles: `
    /* Título a un lado y texto al otro, como las preguntas frecuentes. */
    .fact {
      display: grid;
      gap: 0.75rem 2.5rem;
      padding-block: 2rem;
      border-top: 1px solid color-mix(in srgb, var(--sp-color-text) 15%, transparent);
    }
    @media (min-width: 64rem) {
      .fact {
        grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
      }
    }
  `,
})
export class ProductPage {
  /** Lo entrega el resolver: `null` si la API no respondió; sin producto si no existe. */
  readonly data = input.required<ProductData | null>();

  protected readonly bs = formatBs;
  protected readonly product = computed(() => this.data()?.product ?? null);
  protected readonly box = viewChild(BuyBox);
  protected readonly facts = computed(() => {
    const product = this.product();
    return [
      { heading: 'Ingredientes', body: product?.ingredients ?? '' },
      { heading: 'Modo de uso', body: product?.directions ?? '' },
      { heading: 'Advertencias', body: product?.warnings ?? '' },
      { heading: 'Alérgenos', body: product?.allergens ?? '' },
    ].filter((fact) => fact.body);
  });
  protected readonly sections = computed(() =>
    (this.product()?.sections ?? []).filter(
      ({ type, videoUrl }) => type !== 'FAQ' && (type !== 'VIDEO' || youtubeVideo(videoUrl)),
    ),
  );
  protected readonly questions = computed(() =>
    this.product()?.sections.find((section) => section.type === 'FAQ'),
  );
  private readonly site = inject(Site);
  protected readonly promises = computed(() => [
    'Te confirmamos el envío y el total antes de que pagues.',
    this.site.settings().orders.cashEnabled ? 'Pagas con QR o en efectivo.' : 'Pagas con QR.',
    'No necesitas crear una cuenta.',
  ]);
  protected readonly contact = computed(() => {
    const number = this.site.settings().whatsapp;
    return number
      ? whatsappUrl(number, `Hola, quisiera información sobre ${this.product()?.name}.`)
      : null;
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
        product.summary ??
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
