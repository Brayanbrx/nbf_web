import { httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Picture, formatBs } from 'shared';
import { Page } from '../../core/api';
import { BUNDLES, BundleSummary } from '../../core/bundle-api';
import { AVAILABILITY, PRODUCT_STATUS, toOptions } from '../../core/product-api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { Pagination } from '../../layout/pagination';

@Component({
  selector: 'spa-bundles-page',
  imports: [RouterLink, LoadState, Pagination, Picture],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold">Combos</h1>
      @if (session.has('bundles.create')) {
        <a routerLink="/combos/nuevo" class="btn btn-primary">Nuevo combo</a>
      }
    </div>

    <form
      class="mt-6 grid max-w-2xl items-end gap-3 sm:grid-cols-[2fr_1fr_auto]"
      role="search"
      (submit)="search($event, q.value)"
    >
      <div>
        <label for="q" class="field-label">Buscar por nombre o código</label>
        <input #q id="q" type="search" class="input" autocomplete="off" maxlength="100" />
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
      <button class="btn btn-secondary">Buscar</button>
    </form>

    <div class="mt-6">
      <spa-load-state [resource]="bundles" />
      @if (bundles.hasValue()) {
        @if (bundles.value(); as data) {
          @if (data.items.length) {
            <ul
              class="divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10"
              [attr.aria-busy]="bundles.isLoading()"
            >
              @for (bundle of data.items; track bundle.id) {
                <li class="flex items-center gap-4 px-4 py-3">
                  <div class="grid size-14 shrink-0 place-items-center bg-surface-alt">
                    @if (bundle.image?.image; as image) {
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
                      <a [routerLink]="['/combos', bundle.id]" class="link">{{ bundle.name }}</a>
                      <p class="text-sm text-ink-muted">{{ bundle.sku }}</p>
                    </div>
                    <p class="text-sm">
                      {{ bundle.price ? bs(bundle.price) : 'Sin precio' }}
                      <span class="block text-ink-muted"
                        >{{ bundle.products }}
                        {{ bundle.products === 1 ? 'producto' : 'productos' }}</span
                      >
                    </p>
                    <p class="text-sm">
                      {{ statuses[bundle.status] }}
                      @if (bundle.status === 'PUBLISHED' && !bundle.visible) {
                        <span class="block text-warning">No se ve: revisa sus productos</span>
                      } @else if (bundle.products) {
                        <span class="block text-ink-muted">{{
                          availabilities[bundle.availability]
                        }}</span>
                      }
                    </p>
                  </div>
                </li>
              }
            </ul>
            <spa-pagination [data]="data" (moved)="page.set($event)" />
          } @else {
            <p class="card max-w-2xl" role="status">
              {{
                filtered()
                  ? 'No hay combos que coincidan con esa búsqueda.'
                  : 'Todavía no hay combos. Un combo junta productos, de una o de varias marcas, y se vende como uno solo.'
              }}
            </p>
          }
        }
      }
    </div>
  `,
})
export class BundlesPage {
  protected readonly session = inject(Session);
  protected readonly bs = formatBs;
  protected readonly statuses = PRODUCT_STATUS;
  protected readonly availabilities = AVAILABILITY;
  protected readonly statusOptions = toOptions(PRODUCT_STATUS);
  private readonly query = signal('');
  protected readonly status = signal('');
  private readonly filters = computed(() =>
    Object.fromEntries(
      Object.entries({ q: this.query(), status: this.status() }).filter(([, value]) => value),
    ),
  );
  protected readonly filtered = computed(() => Object.keys(this.filters()).length > 0);
  /** Cada filtro nuevo empieza en la primera página. */
  protected readonly page = linkedSignal({ source: this.filters, computation: () => 0 });
  protected readonly bundles = httpResource<Page<BundleSummary>>(() => ({
    url: BUNDLES,
    params: { ...this.filters(), page: this.page() },
  }));

  protected search(event: Event, value: string): void {
    event.preventDefault();
    this.query.set(value.trim());
  }
}
