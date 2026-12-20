import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BundleGrid } from '../../catalog/bundle-grid';
import { ProductGrid } from '../../catalog/product-grid';
import { Seo, pageSeo } from '../../core/seo';
import { Site } from '../../core/site';
import { Icon } from '../../layout/icon';
import { BrandDoor } from '../brands/brand-door';
import { BuySteps } from '../how-to-buy/buy-steps';
import { HomeHero } from './home-hero';
import { HomeData } from './home.resolver';

@Component({
  selector: 'sp-home-page',
  imports: [BrandDoor, BundleGrid, BuySteps, HomeHero, Icon, ProductGrid, RouterLink],
  template: `
    <sp-home-hero [product]="hero()" />

    @if (data()?.goals; as goals) {
      @if (goals.length) {
        <section class="bg-surface-alt py-12 sm:py-16" aria-labelledby="objetivos">
          <div class="wrap">
            <h2 id="objetivos" class="text-title font-bold text-primary">¿Qué estás buscando?</h2>
            <ul class="mt-6 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
              @for (goal of goals; track goal.slug) {
                <li>
                  <a
                    routerLink="/productos"
                    [queryParams]="{ objetivo: goal.slug }"
                    class="flex h-full min-h-14 items-center gap-2 rounded-full bg-surface pr-4 pl-3 sm:gap-3 sm:pr-6 sm:pl-4 sm:text-lg font-medium ring-1 ring-ink/15 transition-colors hover:bg-primary hover:text-on-primary hover:ring-primary"
                  >
                    <sp-icon [name]="goal.icon" class="size-6 sm:size-7" />
                    {{ goal.name }}
                  </a>
                </li>
              }
            </ul>
          </div>
        </section>
      }
    }

    @if (site.brands().length) {
      <section class="wrap py-14 sm:py-20" aria-labelledby="marcas">
        <h2 id="marcas" class="text-title font-bold text-primary">
          {{ site.brands().length === 1 ? 'Nuestra marca' : 'Nuestras marcas' }}
        </h2>
        <ul
          class="mt-8 grid gap-4 lg:gap-6"
          [class.md:grid-cols-2]="site.brands().length > 1"
          [class.xl:grid-cols-3]="site.brands().length % 3 === 0"
        >
          @for (brand of site.brands(); track brand.slug) {
            <li><sp-brand-door class="h-full" [brand]="brand" /></li>
          }
        </ul>
      </section>
    }

    @for (list of lists(); track list.id) {
      <section class="wrap pb-14 sm:pb-20" [attr.aria-labelledby]="list.id">
        <div class="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <h2 [id]="list.id" class="text-title font-bold text-primary">{{ list.title }}</h2>
          <a routerLink="/productos" class="btn-link">Ver todos los productos</a>
        </div>
        <sp-product-grid [products]="list.products" />
      </section>
    }

    @if (data()?.bundles?.length) {
      <section class="bg-surface-alt py-14 sm:py-20" aria-labelledby="combos">
        <div class="wrap">
          <div class="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <h2 id="combos" class="text-title font-bold text-primary">Combos</h2>
            <a routerLink="/combos" class="btn-link">Ver todos los combos</a>
          </div>
          <sp-bundle-grid [bundles]="data()!.bundles" />
        </div>
      </section>
    }

    @if (site.texts().steps.length) {
      <section class="bg-primary-soft py-14 sm:py-20" aria-labelledby="comprar">
        <div class="wrap">
          <h2 id="comprar" class="text-title font-bold text-primary">Cómo comprar</h2>
          <sp-buy-steps class="mt-8" />
        </div>
      </section>
    }
  `,
})
export class HomePage {
  /** Lo entrega el resolver: `null` si la API no respondió. */
  readonly data = input.required<HomeData | null>();
  protected readonly site = inject(Site);
  private readonly seo = inject(Seo);

  protected readonly hero = computed(() => {
    const { featured = [], newest = [] } = this.data() ?? {};
    return [...featured, ...newest].find((product) => product.image) ?? null;
  });
  /** Un producto no se repite en las dos listas. */
  protected readonly lists = computed(() => {
    const { featured = [], newest = [] } = this.data() ?? {};
    const shown = new Set(featured.map((product) => product.slug));
    return [
      { id: 'destacados', title: 'Destacados', products: featured },
      {
        id: 'nuevos',
        title: 'Recién llegados',
        products: newest.filter((product) => !shown.has(product.slug)),
      },
    ].filter((list) => list.products.length);
  });

  constructor() {
    pageSeo(() => {
      const name = this.site.name();
      const url = this.seo.absolute('/');
      return {
        title: 'Suplementos y bienestar',
        description: this.site.texts().heroText,
        path: '/',
        structuredData: [
          {
            '@type': 'Organization',
            name,
            url,
            logo: this.seo.absolute('/brand/icon-192.png'),
          },
          {
            '@type': 'WebSite',
            name,
            url,
            inLanguage: 'es-BO',
            potentialAction: {
              '@type': 'SearchAction',
              target: `${url}productos?buscar={search_term_string}`,
              'query-input': 'required name=search_term_string',
            },
          },
        ],
      };
    });
  }
}
