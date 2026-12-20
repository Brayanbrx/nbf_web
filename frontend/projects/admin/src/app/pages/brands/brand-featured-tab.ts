import { httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { Submission } from 'shared';
import { ADMIN, Page } from '../../core/api';
import { moved } from '../../core/catalog-forms';
import { EditsData } from '../../core/pending-changes';
import { PRODUCT_STATUS, ProductApi, ProductSummary } from '../../core/product-api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { OrderButtons } from '../../layout/order-buttons';
import { ProblemAlert } from '../../layout/problem-alert';
import { BrandStore } from './brand-store';

const MAX_FEATURED = 12;

/** Productos destacados de la marca, en el orden en que se mostrarán en su página. */
@Component({
  selector: 'spa-brand-featured-tab',
  imports: [LoadState, OrderButtons, ProblemAlert],
  template: `
    <div class="max-w-3xl space-y-6">
      <section aria-labelledby="elegidos">
        <h2 id="elegidos" class="font-semibold">Productos destacados</h2>
        <p class="text-sm text-ink-muted">
          Se muestran en la sección «Productos destacados» de la marca. En la tienda solo aparecen
          los publicados.
        </p>
        <spa-load-state [resource]="saved" />
        @if (list().length) {
          <ol class="mt-3 divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10">
            @for (product of list(); track product.id; let index = $index) {
              <li class="flex items-center gap-3 px-4 py-2">
                <div class="min-w-0 grow break-words">
                  <p>{{ product.name }}</p>
                  <p class="text-sm text-ink-muted">
                    {{ product.sku }} · {{ status[product.status] }}
                  </p>
                </div>
                @if (canEdit) {
                  <button
                    type="button"
                    class="btn-link"
                    [attr.aria-label]="'Quitar ' + product.name"
                    (click)="remove(product)"
                  >
                    Quitar
                  </button>
                  <spa-order-buttons
                    [name]="product.name"
                    [index]="index"
                    [count]="list().length"
                    (moved)="change(move(index, $event))"
                  />
                }
              </li>
            }
          </ol>
        } @else if (saved.hasValue()) {
          <p class="card mt-3">Todavía no elegiste productos.</p>
        }
        <spa-problem-alert class="mt-4 block empty:hidden" [problem]="saving.problem()" />
        @if (canEdit) {
          <button
            type="button"
            class="btn btn-primary mt-4"
            [disabled]="saving.pending() || !hasChanges()"
            (click)="save()"
          >
            Guardar destacados
          </button>
        }
      </section>

      @if (canEdit && canSearch) {
        <section class="card" aria-labelledby="buscar">
          <h2 id="buscar" class="font-semibold">Añadir productos</h2>
          <form class="mt-3 flex items-end gap-2" role="search" (submit)="search($event, q.value)">
            <div class="grow">
              <label for="q" class="field-label">Buscar por nombre o código</label>
              <input #q id="q" type="search" class="input" autocomplete="off" maxlength="100" />
            </div>
            <button class="btn btn-secondary">Buscar</button>
          </form>
          <spa-load-state [resource]="found" />
          <ul class="mt-3 divide-y divide-ink/10">
            @for (product of candidates(); track product.id) {
              <li class="flex items-center gap-3 py-1">
                <p class="min-w-0 grow break-words">
                  {{ product.name }}
                  <span class="text-sm text-ink-muted"
                    >{{ product.sku }} · {{ status[product.status] }}</span
                  >
                </p>
                <button
                  type="button"
                  class="btn-link"
                  [attr.aria-label]="'Añadir ' + product.name"
                  [disabled]="list().length >= max"
                  (click)="change([...list(), product])"
                >
                  Añadir
                </button>
              </li>
            } @empty {
              @if (found.hasValue()) {
                <li class="py-2 text-ink-muted">
                  No hay más productos que añadir con esa búsqueda.
                </li>
              }
            }
          </ul>
        </section>
      }
    </div>
  `,
})
export class BrandFeaturedTab implements EditsData {
  protected readonly max = MAX_FEATURED;
  protected readonly status = PRODUCT_STATUS;
  protected readonly canEdit = inject(Session).has('brands.update');
  protected readonly canSearch = inject(Session).has('products.read');
  protected readonly saving = new Submission();
  private readonly store = inject(BrandStore);
  private readonly api = inject(ProductApi);
  private readonly query = signal('');
  private readonly brandId = computed(() => this.store.brand()?.id);

  protected readonly saved = httpResource<ProductSummary[]>(() => {
    const id = this.brandId();
    return id && `${ADMIN}/brands/${id}/featured-products`;
  });
  protected readonly list = linkedSignal<ProductSummary[]>(() =>
    this.saved.hasValue() ? (this.saved.value() ?? []) : [],
  );
  protected readonly found = httpResource<Page<ProductSummary>>(() => {
    const id = this.brandId();
    return id && this.canEdit && this.canSearch
      ? { url: `${ADMIN}/products`, params: { brandId: id, q: this.query(), size: 30 } }
      : undefined;
  });
  protected readonly candidates = computed(() => {
    const chosen = new Set(this.list().map((product) => product.id));
    const items = this.found.hasValue() ? (this.found.value()?.items ?? []) : [];
    return items.filter((product) => !chosen.has(product.id) && product.status !== 'ARCHIVED');
  });

  hasChanges(): boolean {
    const ids = (products: ProductSummary[]) => products.map((product) => product.id).join();
    return this.saved.hasValue() && ids(this.list()) !== ids(this.saved.value() ?? []);
  }

  protected search(event: Event, value: string): void {
    event.preventDefault();
    this.query.set(value.trim());
  }

  protected change(next: ProductSummary[]): void {
    this.store.notice.set('');
    this.list.set(next);
  }

  protected move(index: number, step: -1 | 1): ProductSummary[] {
    return moved(this.list(), index, step);
  }

  protected remove(product: ProductSummary): void {
    this.change(this.list().filter((other) => other.id !== product.id));
  }

  protected async save(): Promise<void> {
    await this.saving.run(async () => {
      const ids = this.list().map((product) => product.id);
      this.saved.set(await this.api.setFeatured(this.brandId()!, ids));
      this.store.notice.set('Destacados guardados.');
    });
  }
}
