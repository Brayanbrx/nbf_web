import { httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Picture, formatAmount, formatBs } from 'shared';
import { ADMIN, Page } from '../../core/api';
import { CURRENCY_SYMBOL } from '../../core/price';
import {
  AVAILABILITY,
  PRODUCT_STATUS,
  ProductOptions,
  ProductSummary,
  toOptions,
} from '../../core/product-api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { Pagination } from '../../layout/pagination';

@Component({
  selector: 'spa-products-page',
  imports: [RouterLink, LoadState, Pagination, Picture],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold">Productos</h1>
      <div class="flex flex-wrap gap-2">
        @if (session.has('catalog.import.preview')) {
          <a class="btn btn-secondary" routerLink="/productos/excel">Importar Excel</a>
          <a class="btn btn-secondary" routerLink="/productos/fotos">Subir fotos en ZIP</a>
        }
        @if (session.has('catalog.export')) {
          <a class="btn btn-secondary" href="/api/v1/admin/products/export" download>
            Exportar catálogo completo
          </a>
        }
        @if (session.has('products.create', 'products.read')) {
          <a routerLink="/productos/nuevo" class="btn btn-primary">Nuevo producto</a>
        }
      </div>
    </div>

    <form
      class="mt-6 grid max-w-4xl items-end gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]"
      role="search"
      (submit)="search($event, q.value)"
    >
      <div>
        <label for="q" class="field-label">Buscar por nombre, código, marca o categoría</label>
        <input #q id="q" type="search" class="input" autocomplete="off" maxlength="100" />
      </div>
      <div>
        <label for="marca" class="field-label">Marca</label>
        <select #brand id="marca" class="input" (change)="brandId.set(brand.value)">
          <option value="">Todas</option>
          @for (option of brands(); track option.id) {
            <option [value]="option.id">{{ option.name }}</option>
          }
        </select>
      </div>
      <div>
        <label for="estado" class="field-label">Estado</label>
        <select #state id="estado" class="input" (change)="status.set(state.value)">
          <option value="">Todos</option>
          @for (option of statusOptions; track option.value) {
            <option [value]="option.value">{{ option.label }}</option>
          }
        </select>
      </div>
      <div>
        <label for="disponibilidad" class="field-label">Disponibilidad</label>
        <select #stock id="disponibilidad" class="input" (change)="availability.set(stock.value)">
          <option value="">Todas</option>
          @for (option of availabilityOptions; track option.value) {
            <option [value]="option.value">{{ option.label }}</option>
          }
        </select>
      </div>
      <button class="btn btn-secondary">Buscar</button>
    </form>

    <div class="mt-6">
      <spa-load-state [resource]="products" />
      @if (products.hasValue()) {
        @if (products.value(); as data) {
          @if (data.items.length) {
            <ul
              class="divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10"
              [attr.aria-busy]="products.isLoading()"
            >
              @for (product of data.items; track product.id) {
                <li class="flex items-center gap-4 px-4 py-3">
                  <div class="grid size-14 shrink-0 place-items-center bg-surface-alt">
                    @if (product.image?.image; as image) {
                      <sps-picture
                        imageClass="max-h-14 w-auto max-w-full"
                        sizes="3.5rem"
                        alt=""
                        [image]="image"
                      />
                    } @else {
                      <span class="text-center text-xs text-ink-muted">Sin foto</span>
                    }
                  </div>
                  <div class="min-w-0 grow break-words sm:grid sm:grid-cols-[2fr_1fr_1fr] sm:gap-4">
                    <div>
                      <a [routerLink]="['/productos', product.id]" class="link">{{
                        product.name
                      }}</a>
                      <p class="text-sm text-ink-muted">
                        {{ product.brandName }} · {{ product.sku }}
                      </p>
                    </div>
                    <p class="text-sm">
                      @if (product.price; as price) {
                        {{ bs(price) }}
                        @if (product.priceCurrency !== 'BOB') {
                          <span class="block text-ink-muted"
                            >{{ symbols[product.priceCurrency] }}
                            {{ amount(product.basePrice!) }}</span
                          >
                        }
                      } @else {
                        Sin precio
                      }
                    </p>
                    <p class="text-sm">
                      {{ statuses[product.status] }}
                      <span class="block text-ink-muted">{{
                        availabilities[product.availability]
                      }}</span>
                    </p>
                  </div>
                </li>
              }
            </ul>
            <spa-pagination [data]="data" (moved)="page.set($event)" />
          } @else {
            <p class="card" role="status">
              {{
                filtered()
                  ? 'No hay productos que coincidan con esos filtros.'
                  : 'Todavía no hay productos.'
              }}
            </p>
          }
        }
      }
    </div>
  `,
})
export class ProductsPage {
  protected readonly session = inject(Session);
  protected readonly bs = formatBs;
  protected readonly amount = formatAmount;
  protected readonly symbols = CURRENCY_SYMBOL;
  protected readonly statuses = PRODUCT_STATUS;
  protected readonly availabilities = AVAILABILITY;
  protected readonly statusOptions = toOptions(PRODUCT_STATUS);
  protected readonly availabilityOptions = toOptions(AVAILABILITY);

  private readonly query = signal('');
  protected readonly brandId = signal('');
  protected readonly status = signal('');
  protected readonly availability = signal('');
  private readonly filters = computed(() => {
    const all = {
      q: this.query(),
      brandId: this.brandId(),
      status: this.status(),
      availability: this.availability(),
    };
    return Object.fromEntries(Object.entries(all).filter(([, value]) => value));
  });
  protected readonly filtered = computed(() => Object.keys(this.filters()).length > 0);
  /** Cada filtro nuevo empieza en la primera página. */
  protected readonly page = linkedSignal({ source: this.filters, computation: () => 0 });
  protected readonly products = httpResource<Page<ProductSummary>>(() => ({
    url: `${ADMIN}/products`,
    params: { ...this.filters(), page: this.page() },
  }));
  private readonly options = httpResource<ProductOptions>(() => `${ADMIN}/products/options`);
  protected readonly brands = computed(() =>
    this.options.hasValue() ? this.options.value()!.brands : [],
  );

  protected search(event: Event, value: string): void {
    event.preventDefault();
    this.query.set(value.trim());
  }
}
