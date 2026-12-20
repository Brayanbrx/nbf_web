import { httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Picture, Submission } from 'shared';
import { ADMIN } from '../../core/api';
import { BRAND_STATUS, BrandSummary, CatalogApi } from '../../core/catalog-api';
import { formatRate, moved } from '../../core/catalog-forms';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { OrderButtons } from '../../layout/order-buttons';
import { ProblemAlert } from '../../layout/problem-alert';

@Component({
  selector: 'spa-brands-page',
  imports: [RouterLink, LoadState, OrderButtons, Picture, ProblemAlert],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold">Marcas</h1>
      @if (session.has('brands.create')) {
        <a routerLink="/marcas/nueva" class="btn btn-primary">Nueva marca</a>
      }
    </div>
    <p class="mt-1 text-ink-muted">Aparecen en la tienda en este mismo orden.</p>
    <spa-problem-alert
      class="mt-4 block max-w-3xl empty:hidden"
      [problem]="ordering.problem()"
      (reload)="reload()"
    />
    <div class="mt-6 max-w-3xl">
      <spa-load-state [resource]="brands" />
      @if (brands.hasValue()) {
        @if (brands.value(); as list) {
          @if (list.length) {
            <ul class="divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10">
              @for (brand of list; track brand.id; let index = $index) {
                <li class="flex items-center gap-3 px-4 py-3 sm:gap-4">
                  <div class="grid h-12 w-16 shrink-0 sm:w-24 place-items-center">
                    @if (brand.logo?.image; as image) {
                      <sps-picture
                        imageClass="max-h-12 w-auto max-w-full"
                        sizes="6rem"
                        [image]="image"
                        alt=""
                      />
                    } @else {
                      <span class="text-xs text-ink-muted">Sin logo</span>
                    }
                  </div>
                  <div class="min-w-0 grow break-words">
                    <a [routerLink]="['/marcas', brand.id]" class="link">{{ brand.name }}</a>
                    <p class="text-sm text-ink-muted">
                      {{ status[brand.status] }}
                      @if (brand.priceCurrency === 'USD') {
                        · 1 US$ = Bs {{ formatRate(brand.exchangeRate) }}
                      }
                    </p>
                  </div>
                  @if (session.has('brands.update')) {
                    <spa-order-buttons
                      [name]="brand.name"
                      [index]="index"
                      [count]="list.length"
                      (moved)="move(list, index, $event)"
                    />
                  }
                </li>
              }
            </ul>
          } @else {
            <p class="card" role="status">Todavía no hay marcas.</p>
          }
        }
      }
    </div>
  `,
})
export class BrandsPage {
  protected readonly session = inject(Session);
  protected readonly status = BRAND_STATUS;
  protected readonly formatRate = formatRate;
  protected readonly ordering = new Submission();
  protected readonly brands = httpResource<BrandSummary[]>(() => `${ADMIN}/brands`);
  private readonly api = inject(CatalogApi);

  protected async move(list: BrandSummary[], index: number, step: -1 | 1): Promise<void> {
    const next = moved(list, index, step);
    await this.ordering.run(async () => {
      await this.api.orderBrands(next.map((brand) => brand.id));
      this.brands.set(next);
    });
  }

  protected reload(): void {
    this.ordering.clear();
    this.brands.reload();
  }
}
