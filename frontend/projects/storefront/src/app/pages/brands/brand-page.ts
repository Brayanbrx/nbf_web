import { Component, computed, inject, input } from '@angular/core';
import { Site, whatsappUrl } from '../../core/site';
import { LandingBlock, LandingSection, landingSections, fallbackUrl, youtubeVideo } from 'shared';
import { BundleGrid } from '../../catalog/bundle-grid';
import { BrandData } from '../../catalog/catalog.resolvers';
import { ProductGrid } from '../../catalog/product-grid';
import { Seo, pageSeo } from '../../core/seo';
import { Unavailable } from '../../layout/unavailable';
import { NotFoundPage } from '../not-found/not-found-page';

/**
 * Página de cualquier marca: pinta las secciones del panel en su orden. Los colores, la letra y las esquinas
 * llegan por las variables del tema, así que una marca nueva no necesita código.
 */
@Component({
  selector: 'sp-brand-page',
  imports: [BundleGrid, NotFoundPage, LandingBlock, ProductGrid, Unavailable],
  template: `
    @if (brand(); as brand) {
      @if (!hasHero()) {
        <h1 class="sr-only">{{ brand.name }}</h1>
      }
      @for (section of sections(); track $index; let first = $first) {
        <sps-landing-block
          [block]="section"
          [slug]="brand.slug"
          [name]="brand.name"
          [contact]="contact()"
          [product]="product(section)"
          [first]="first"
        >
          @switch (section.type) {
            @case ('FEATURED') {
              <sp-product-grid [products]="data()!.products" [fill]="true" />
            }
            @case ('NEWEST') {
              <sp-product-grid [products]="data()!.newest" [fill]="true" />
            }
            @case ('BUNDLES') {
              <sp-bundle-grid [bundles]="data()!.bundles" />
            }
          }
        </sps-landing-block>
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
  private readonly site = inject(Site);
  protected readonly contact = computed(() => {
    const number = this.site.settings().whatsapp;
    return number
      ? whatsappUrl(number, 'Hola, quisiera información sobre ' + this.brand()?.name + '.')
      : null;
  });
  protected readonly sections = computed(() => {
    const data = this.data();
    if (!data?.brand) return [];
    return landingSections(data.brand).filter((section) => {
      switch (section.type) {
        case 'FEATURED':
          return data.products.length > 0;
        case 'SPOTLIGHT':
          return !!this.product(section);
        case 'VIDEO':
          return !!youtubeVideo(section.videoUrl);
        case 'NEWEST':
          return data.newest.length > 0;
        case 'BUNDLES':
          return data.bundles.length > 0;
        default:
          return true;
      }
    });
  });
  protected readonly hasHero = computed(() =>
    this.sections().some((section) => section.type === 'HERO'),
  );

  protected product({ type, productSlug }: LandingSection) {
    const data = this.data();
    if (!data || type !== 'SPOTLIGHT') return null;
    return (productSlug ? data.spotlights?.[productSlug] : data.products[0]) ?? null;
  }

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
}
