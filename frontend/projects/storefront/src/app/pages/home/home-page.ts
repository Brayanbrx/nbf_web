import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BundleGrid } from '../../catalog/bundle-grid';
import { ProductGrid } from '../../catalog/product-grid';
import { Seo, pageSeo } from '../../core/seo';
import { Site, whatsappUrl } from '../../core/site';
import { Icon } from '../../layout/icon';
import { BrandDoor } from '../brands/brand-door';
import { BuySteps } from '../how-to-buy/buy-steps';
import { HomeDesign, HomeLayout } from 'shared';
import { HomeData } from './home.resolver';

@Component({
  selector: 'sp-home-page',
  imports: [BrandDoor, BundleGrid, BuySteps, HomeLayout, Icon, ProductGrid, RouterLink],
  template: `
    <sps-home-layout
      [design]="design()"
      [name]="site.name()"
      [catalog]="data()"
      [contact]="contact()"
      [brandCount]="site.brands().length"
      [stepCount]="site.texts().steps.length"
    >
      <ng-template let-type let-products="products">
        @switch (type) {
          @case ('GOALS') {
            <ul class="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
              @for (goal of data().goals; track goal.slug) {
                <li>
                  <a
                    routerLink="/productos"
                    [queryParams]="{ objetivo: goal.slug }"
                    class="flex h-full min-h-14 items-center gap-2 rounded-full bg-surface pr-4 pl-3 sm:gap-3 sm:pr-6 sm:pl-4 sm:text-lg font-medium ring-1 ring-ink/15 transition-colors hover:bg-primary hover:text-on-primary"
                  >
                    <sp-icon [name]="goal.icon" class="size-6 sm:size-7" />
                    {{ goal.name }}
                  </a>
                </li>
              }
            </ul>
          }
          @case ('BRANDS') {
            <ul
              class="grid gap-4 lg:gap-6"
              [class.md:grid-cols-2]="site.brands().length > 1"
              [class.xl:grid-cols-3]="site.brands().length % 3 === 0"
            >
              @for (brand of site.brands(); track brand.slug) {
                <li><sp-brand-door class="h-full" [brand]="brand" /></li>
              }
            </ul>
          }
          @case ('BUNDLES') {
            <sp-bundle-grid [bundles]="data().bundles" />
          }
          @case ('BUY_STEPS') {
            <sp-buy-steps />
          }
          @default {
            <sp-product-grid [products]="products" />
          }
        }
      </ng-template>
    </sps-home-layout>
  `,
})
export class HomePage {
  readonly data = input.required<HomeData>();
  protected readonly site = inject(Site);
  private readonly seo = inject(Seo);
  protected readonly contact = computed(() => {
    const number = this.site.settings().whatsapp;
    return number ? whatsappUrl(number) : null;
  });
  protected readonly design = computed<HomeDesign>(
    () =>
      this.data().design ?? {
        theme: null,
        sections: [
          {
            type: 'HERO',
            title: this.site.texts().heroTitle,
            body: this.site.texts().heroText,
            desktopImage: null,
            imageAlt: null,
            buttonLabel: null,
            items: [],
          },
        ],
      },
  );

  constructor() {
    pageSeo(() => {
      const name = this.site.name();
      const url = this.seo.absolute('/');
      return {
        title: 'Suplementos y bienestar',
        description:
          this.design().sections.find((s) => s.type === 'HERO')?.body ||
          this.design()
            .sections.find((s) => s.body)
            ?.body?.slice(0, 155) ||
          undefined,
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
