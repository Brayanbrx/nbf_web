import { Component, inject } from '@angular/core';
import { pageSeo } from '../../core/seo';
import { Site } from '../../core/site';
import { BrandDoor } from './brand-door';

@Component({
  selector: 'sp-brands-page',
  imports: [BrandDoor],
  template: `
    <div class="wrap py-8 sm:py-12">
      <h1 class="text-headline font-bold text-primary">Nuestras marcas</h1>
      @if (site.brands().length) {
        <h2 class="sr-only">Elige una marca</h2>
        <ul class="mt-8 grid gap-4 md:grid-cols-2 lg:gap-6">
          @for (brand of site.brands(); track brand.slug) {
            <li><sp-brand-door class="h-full" [brand]="brand" /></li>
          }
        </ul>
      } @else {
        <p class="mt-4 text-lg text-ink-muted">Todavía no hay marcas publicadas.</p>
      }
    </div>
  `,
})
export class BrandsPage {
  protected readonly site = inject(Site);

  constructor() {
    pageSeo(() => {
      const names = this.site.brands().map((brand) => brand.name);
      return {
        title: 'Marcas',
        description: names.length
          ? `Conoce las marcas de ${this.site.name()}: ${names.join(', ')}.`
          : undefined,
        path: names.length ? '/marcas' : undefined,
      };
    });
  }
}
