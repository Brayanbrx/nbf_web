import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { pageSeo } from '../core/seo';
import { Site } from '../core/site';
import { Unavailable } from '../layout/unavailable';
import { BundleGrid } from './bundle-grid';
import { Bundle } from './catalog-api';

@Component({
  selector: 'sp-bundles-page',
  imports: [BundleGrid, RouterLink, Unavailable],
  template: `
    <div class="wrap py-8 sm:py-12">
      <h1 class="text-headline font-bold text-primary">Combos</h1>
      @if (data(); as bundles) {
        @if (bundles.length) {
          <p class="mt-3 max-w-prose text-lg text-ink-muted">
            Varios productos en una sola compra. Cada combo muestra lo que lleva.
          </p>
          <h2 class="sr-only">Todos los combos</h2>
          <sp-bundle-grid class="mt-8" [bundles]="bundles" [eager]="2" />
        } @else {
          <p class="mt-6 text-lg text-ink-muted">Ahora no hay combos a la venta.</p>
          <a routerLink="/productos" class="btn btn-primary mt-6">Ver productos</a>
        }
      } @else {
        <sp-unavailable class="mt-6 block" />
      }
    </div>
  `,
})
export class BundlesPage {
  /** Lo entrega el resolver: `null` si la API no respondió. */
  readonly data = input.required<Bundle[] | null>();
  private readonly site = inject(Site);

  constructor() {
    pageSeo(() => ({
      title: 'Combos',
      description: `Combos de productos en ${this.site.name()}, con precios en bolivianos y pedidos por WhatsApp.`,
      // Vacía no aporta nada a un buscador.
      path: this.data()?.length ? '/combos' : undefined,
    }));
  }
}
