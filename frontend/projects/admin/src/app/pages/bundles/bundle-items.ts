import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
} from '@angular/forms';
import { formatBs } from 'shared';
import { map, startWith, switchMap } from 'rxjs';
import { ADMIN, Page } from '../../core/api';
import { BundleProduct } from '../../core/bundle-api';
import { whole } from '../../core/catalog-forms';
import { fromCents, toCents } from '../../core/price';
import { AVAILABILITY, PRODUCT_STATUS, ProductSummary } from '../../core/product-api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { OrderButtons } from '../../layout/order-buttons';

export interface ItemControls {
  product: FormControl<BundleProduct>;
  quantity: FormControl<string>;
}

export function itemGroup(
  fb: NonNullableFormBuilder,
  product: BundleProduct,
  quantity: number,
): FormGroup<ItemControls> {
  return fb.group({
    product: fb.control(product),
    quantity: fb.control(String(quantity), whole(1, 99)),
  });
}

const MAX_ITEMS = 20;

/** Productos del combo, de cualquier marca, con la cantidad de cada uno. */
@Component({
  selector: 'spa-bundle-items',
  imports: [LoadState, OrderButtons, ReactiveFormsModule],
  host: { class: 'block' },
  template: `
    <section class="card space-y-4" aria-labelledby="productos">
      <div>
        <h2 id="productos" class="font-semibold">Qué lleva</h2>
        <p class="text-sm text-ink-muted">
          Hasta {{ max }} productos, de una o de varias marcas. Si uno deja de verse en la tienda,
          el combo tampoco se ve; si se agota, no se puede pedir.
        </p>
      </div>
      @if (items().length) {
        <ol class="divide-y divide-ink/10">
          @for (item of items(); track item.controls.product.value.productId; let index = $index) {
            @let product = item.controls.product.value;
            <li class="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <div class="min-w-48 grow basis-0 break-words">
                <p class="font-medium">{{ product.name }}</p>
                <p class="text-sm text-ink-muted">
                  {{ product.brandName }}, {{ product.sku }}.
                  {{ product.price ? bs(product.price) + ' c/u' : 'Sin precio' }}
                </p>
                @if (!product.visible) {
                  <p class="text-sm text-warning">
                    No se ve en la tienda:
                    {{
                      product.status === 'PUBLISHED'
                        ? 'falta publicar su marca.'
                        : 'está en «' + status[product.status] + '».'
                    }}
                  </p>
                } @else if (product.availability !== 'AVAILABLE') {
                  <p class="text-sm text-warning">{{ availability[product.availability] }}</p>
                }
                @if (errorOf(item); as message) {
                  <p class="field-error" role="alert">{{ message }}</p>
                }
              </div>
              <label class="flex items-center gap-2">
                <span class="text-sm"
                  >Cantidad<span class="sr-only"> de {{ product.name }}</span></span
                >
                <input
                  type="text"
                  inputmode="numeric"
                  autocomplete="off"
                  class="input w-16! text-center"
                  [formControl]="item.controls.quantity"
                  [attr.aria-invalid]="item.controls.quantity.invalid ? 'true' : null"
                />
              </label>
              <spa-order-buttons
                [name]="product.name"
                [index]="index"
                [count]="items().length"
                (moved)="move(index, $event)"
              />
              <button
                type="button"
                class="btn-link"
                [attr.aria-label]="'Quitar ' + product.name"
                (click)="remove(index)"
              >
                Quitar
              </button>
            </li>
          }
        </ol>
        <p>
          Por separado: <strong data-testid="separate">{{ sum() ?? '—' }}</strong>
        </p>
      } @else {
        <p>Todavía no elegiste productos.</p>
      }
      @if (listError(); as message) {
        <p class="field-error" role="alert">{{ message }}</p>
      }

      @if (canEdit() && canSearch && items().length < max) {
        <div class="border-t border-ink/10 pt-4">
          <label for="buscar-producto" class="field-label">Añadir productos</label>
          <div class="flex gap-2" role="search">
            <!-- Está dentro del formulario del combo: Intro busca, no guarda. -->
            <input
              #q
              id="buscar-producto"
              type="search"
              class="input"
              autocomplete="off"
              maxlength="100"
              placeholder="Nombre, código o marca"
              (keydown.enter)="search($event, q.value)"
            />
            <button type="button" class="btn btn-secondary" (click)="search($event, q.value)">
              Buscar
            </button>
          </div>
          <spa-load-state [resource]="found" />
          @if (found.hasValue()) {
            <ul class="mt-2 divide-y divide-ink/10">
              @for (product of candidates(); track product.id) {
                <li class="flex items-center gap-3 py-1">
                  <p class="min-w-0 grow break-words">
                    {{ product.name }}
                    <span class="block text-sm text-ink-muted"
                      >{{ product.brandName }}, {{ product.sku }}.
                      {{ product.price ? bs(product.price) : 'Sin precio' }}.
                      {{ status[product.status] }}</span
                    >
                  </p>
                  <button
                    type="button"
                    class="btn-link"
                    [attr.aria-label]="'Añadir ' + product.name"
                    (click)="add(product)"
                  >
                    Añadir
                  </button>
                </li>
              } @empty {
                <li class="py-2 text-ink-muted">
                  No hay más productos que añadir con esa búsqueda.
                </li>
              }
            </ul>
          }
        </div>
      }
      <p role="status" class="text-sm text-ink-muted">{{ notice() }}</p>
    </section>
  `,
})
export class BundleItems {
  readonly list = input.required<FormArray<FormGroup<ItemControls>>>();
  readonly canEdit = input.required<boolean>();

  protected readonly max = MAX_ITEMS;
  protected readonly bs = formatBs;
  protected readonly status = PRODUCT_STATUS;
  protected readonly availability = AVAILABILITY;
  protected readonly canSearch = inject(Session).has('products.read');
  protected readonly notice = signal('');
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly query = signal<string | undefined>(undefined);
  protected readonly items = toSignal(
    toObservable(this.list).pipe(
      switchMap((array) =>
        array.events.pipe(
          startWith(null),
          map(() => [...array.controls]),
        ),
      ),
    ),
    { initialValue: [] },
  );
  protected readonly listError = computed(() => {
    this.items();
    return this.list().errors?.['server'] ?? null;
  });
  /** Como lo suma el servidor; `null` si falta un precio o hay una cantidad mal escrita. */
  protected readonly sum = computed(() => {
    let cents = 0n;
    for (const { controls } of this.items()) {
      const { price } = controls.product.value;
      if (!price || controls.quantity.invalid) {
        return null;
      }
      cents += toCents(price) * BigInt(controls.quantity.value.trim());
    }
    return formatBs(fromCents(cents));
  });
  /** No busca nada hasta que se pide. */
  protected readonly found = httpResource<Page<ProductSummary>>(() => {
    const q = this.query();
    return q === undefined ? undefined : { url: `${ADMIN}/products`, params: { q, size: 30 } };
  });
  protected readonly candidates = computed(() => {
    const chosen = new Set(this.items().map(({ controls }) => controls.product.value.productId));
    const items = this.found.hasValue() ? (this.found.value()?.items ?? []) : [];
    return items.filter((product) => !chosen.has(product.id) && product.status !== 'ARCHIVED');
  });

  protected errorOf({ errors, controls }: FormGroup<ItemControls>): string | null {
    return (
      errors?.['server'] ??
      controls.quantity.errors?.['server'] ??
      (controls.quantity.invalid ? 'Escribe una cantidad entera, de 1 a 99.' : null)
    );
  }

  protected search(event: Event, value: string): void {
    event.preventDefault();
    this.query.set(value.trim());
  }

  protected add(product: ProductSummary): void {
    const { id, name, sku, brandName, status, availability, price } = product;
    this.list().push(
      itemGroup(
        this.fb,
        // Si su marca no está publicada lo dirá el servidor al guardar.
        {
          productId: id,
          name,
          sku,
          brandName,
          status,
          availability,
          price,
          visible: status === 'PUBLISHED',
        },
        1,
      ),
    );
    this.changed(`Añadiste ${name}. Falta guardar los cambios.`);
  }

  protected remove(index: number): void {
    const { name } = this.list().at(index).controls.product.value;
    this.list().removeAt(index);
    this.changed(`Quitaste ${name}. Falta guardar los cambios.`);
  }

  protected move(index: number, step: -1 | 1): void {
    const item = this.list().at(index);
    this.list().removeAt(index, { emitEvent: false });
    this.list().insert(index + step, item);
    this.changed('');
  }

  private changed(notice: string): void {
    this.list().markAsDirty();
    this.notice.set(notice);
  }
}
