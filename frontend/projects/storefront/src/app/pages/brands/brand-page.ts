import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Picture, fallbackUrl } from 'shared';
import { BundleGrid } from '../../catalog/bundle-grid';
import { BrandData } from '../../catalog/catalog.resolvers';
import { BrandSection } from '../../catalog/catalog-api';
import { ProductGrid } from '../../catalog/product-grid';
import { Seo, pageSeo } from '../../core/seo';
import { Unavailable } from '../../layout/unavailable';
import { NotFoundPage } from '../not-found/not-found-page';

const EMPTY = {
  title: null,
  body: null,
  buttonLabel: null,
  imageAlt: null,
  desktopImage: null,
  mobileImage: null,
  items: [],
};

/**
 * Página de cualquier marca: pinta las secciones del panel en su orden. Los colores, la letra y las esquinas
 * llegan por las variables del tema, así que una marca nueva no necesita código.
 */
@Component({
  selector: 'sp-brand-page',
  imports: [BundleGrid, NotFoundPage, Picture, ProductGrid, RouterLink, Unavailable],
  template: `
    @if (brand(); as brand) {
      @for (section of sections(); track $index; let first = $first) {
        @switch (section.type) {
          @case ('HERO') {
            <section class="relative bg-primary text-on-primary">
              @if (section.desktopImage ?? section.mobileImage; as image) {
                <sps-picture
                  imageClass="max-h-[38rem] min-h-72 w-full object-cover"
                  sizes="100vw"
                  [image]="image"
                  [narrow]="section.mobileImage"
                  [alt]="section.imageAlt ?? ''"
                  [eager]="first"
                />
              }
              <div
                class="wrap"
                [class.lg:absolute]="hasImage(section)"
                [class.lg:inset-x-0]="hasImage(section)"
                [class.lg:bottom-0]="hasImage(section)"
              >
                <div
                  class="max-w-2xl"
                  [class]="
                    hasImage(section)
                      ? 'py-10 lg:rounded-t-brand lg:bg-primary lg:px-10'
                      : 'py-16 sm:py-28'
                  "
                >
                  <h1 class="text-display font-extrabold text-balance break-words">
                    {{ section.title }}
                  </h1>
                  @if (section.body) {
                    <p class="mt-5 text-lg whitespace-pre-line sm:text-xl">{{ section.body }}</p>
                  }
                  <a
                    routerLink="/productos"
                    [queryParams]="{ marca: brand.slug }"
                    class="btn mt-8 bg-surface text-ink outline-current hover:bg-surface-alt"
                    >{{ section.buttonLabel || 'Ver productos' }}</a
                  >
                </div>
              </div>
            </section>
          }
          @case ('STORY') {
            <section class="wrap grid items-center gap-8 py-14 sm:py-20 lg:grid-cols-2 lg:gap-16">
              <div [class.lg:order-last]="$index % 2 === 0">
                <h2 class="text-title font-bold text-primary">{{ section.title }}</h2>
                <p class="mt-4 max-w-[65ch] text-lg whitespace-pre-line">{{ section.body }}</p>
              </div>
              @if (section.desktopImage; as image) {
                <sps-picture
                  imageClass="w-full rounded-brand"
                  sizes="(min-width: 64rem) 36rem, 92vw"
                  [image]="image"
                  [alt]="section.imageAlt ?? ''"
                />
              } @else {
                <span class="hidden h-2 bg-accent lg:block" aria-hidden="true"></span>
              }
            </section>
          }
          @case ('FEATURED') {
            @if (products().length) {
              <section class="bg-surface-alt py-14 sm:py-20" aria-labelledby="destacados">
                <div class="wrap">
                  <div class="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                    <h2 id="destacados" class="text-title font-bold text-primary">
                      {{ section.title || 'Productos de ' + brand.name }}
                    </h2>
                    <a
                      routerLink="/productos"
                      [queryParams]="{ marca: brand.slug }"
                      class="btn-link"
                      >Ver todos los productos</a
                    >
                  </div>
                  <sp-product-grid [products]="products()" />
                </div>
              </section>
            }
            @if (data()!.bundles.length) {
              <section class="wrap py-14 sm:py-20" aria-labelledby="combos">
                <h2 id="combos" class="mb-8 text-title font-bold text-primary">
                  Combos de {{ brand.name }}
                </h2>
                <sp-bundle-grid [bundles]="data()!.bundles" />
              </section>
            }
          }
          @case ('FAQ') {
            <section class="wrap py-14 sm:py-20">
              <h2 class="text-title font-bold text-primary">
                {{ section.title || 'Preguntas frecuentes' }}
              </h2>
              <div class="mt-6 max-w-3xl border-t border-ink/15">
                @for (item of section.items; track $index) {
                  <details class="disclosure">
                    <summary>{{ item.question }}</summary>
                    <p>{{ item.answer }}</p>
                  </details>
                }
              </div>
            </section>
          }
        }
      }
    } @else if (data()) {
      <sp-not-found-page />
    } @else {
      <div class="wrap py-10"><sp-unavailable /></div>
    }
  `,
})
export class BrandPage {
  /** Lo entrega el resolver: `null` si la API no respondió; sin marca si no está publicada. */
  readonly data = input.required<BrandData | null>();
  protected readonly brand = computed(() => this.data()?.brand ?? null);
  protected readonly products = computed(() => this.data()?.products ?? []);

  /** Lo que el panel no configuró se completa con los datos básicos: siempre hay portada y productos. */
  protected readonly sections = computed((): BrandSection[] => {
    const brand = this.brand();
    if (!brand) {
      return [];
    }
    const sections = [...brand.sections];
    const has = (type: BrandSection['type']) => sections.some((section) => section.type === type);
    if (!has('HERO')) {
      sections.unshift({ ...EMPTY, type: 'HERO', title: brand.name, body: brand.tagline });
    }
    if (!has('STORY') && brand.description) {
      const hero = sections.findIndex((section) => section.type === 'HERO');
      sections.splice(hero + 1, 0, {
        ...EMPTY,
        type: 'STORY',
        title: `Sobre ${brand.name}`,
        body: brand.description,
      });
    }
    if (!has('FEATURED')) {
      sections.push({ ...EMPTY, type: 'FEATURED' });
    }
    return sections;
  });
  private readonly seo = inject(Seo);

  constructor() {
    pageSeo(() => {
      const brand = this.brand();
      if (!brand) {
        return { title: this.data() ? 'Página no encontrada' : 'Página no disponible' };
      }
      const path = `/marcas/${brand.slug}`;
      const hero = brand.sections.find((section) => section.type === 'HERO');
      const photo = hero?.desktopImage ?? hero?.mobileImage;
      return {
        title: brand.name,
        description: brand.tagline ?? brand.description?.slice(0, 155),
        path,
        image: photo ? { url: fallbackUrl(photo), alt: hero?.imageAlt ?? brand.name } : undefined,
        structuredData: [
          {
            '@type': 'Brand',
            name: brand.name,
            url: this.seo.absolute(path),
            logo: brand.logo ? this.seo.absolute(fallbackUrl(brand.logo)) : undefined,
            description: brand.description ?? undefined,
          },
        ],
      };
    });
  }

  protected hasImage(section: BrandSection): boolean {
    return !!(section.desktopImage ?? section.mobileImage);
  }
}
