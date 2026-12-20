import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Modal, Picture, formatBs } from 'shared';
import { AvailabilityLabel } from '../catalog/availability-label';
import { pageSeo } from '../core/seo';
import { SITE_ORIGIN } from '../core/site-origin';
import { BundleParts } from './bundle-parts';
import { Cart, isBundle, pathOf } from './cart';
import { Quote, quoteOf } from './order-api';
import { OrderFailure } from './order-failure';
import { QuantityField } from './quantity-field';

@Component({
  selector: 'sp-cart-page',
  imports: [
    AvailabilityLabel,
    BundleParts,
    Modal,
    OrderFailure,
    Picture,
    QuantityField,
    RouterLink,
  ],
  template: `
    <div class="wrap py-8 sm:py-12">
      <h1 class="text-headline font-bold text-primary">Carrito</h1>
      <div role="status">
        @if (cart.notices().length) {
          <ul class="alert alert-info mt-6 space-y-1">
            @for (notice of cart.notices(); track $index) {
              <li>{{ notice }}</li>
            }
          </ul>
        }
      </div>

      @if (!cart.ready()) {
        <p class="mt-6 text-ink-muted">Cargando tu carrito…</p>
      } @else if (!cart.items().length) {
        <p class="mt-6 max-w-prose text-lg text-ink-muted">
          Todavía no hay productos. Agrega los que quieras, de una o de varias marcas, y envíalos en
          un solo pedido.
        </p>
        <a routerLink="/productos" class="btn btn-primary mt-6">Ver productos</a>
      } @else {
        @if (quote.problem(); as problem) {
          <sp-order-failure
            class="mt-6 block max-w-2xl"
            heading="No pudimos actualizar los precios"
            [problem]="problem"
            [items]="inquiry()"
            (retry)="quote.reload()"
          />
        }
        @if (quote.value(); as current) {
          <div class="mt-8 grid items-start gap-10 lg:grid-cols-[1fr_22rem]">
            <div>
              <ul class="divide-y divide-ink/15 border-y border-ink/15">
                @for (line of lines(); track line.product) {
                  <li class="flex gap-4 py-5">
                    <a
                      [routerLink]="path(line.product)"
                      tabindex="-1"
                      aria-hidden="true"
                      class="relative size-20 shrink-0 rounded-brand bg-white ring-1 ring-ink/10 sm:size-28"
                    >
                      @if (line.image; as image) {
                        <sps-picture
                          class="absolute inset-1.5"
                          imageClass="size-full object-contain"
                          sizes="7rem"
                          alt=""
                          [image]="image"
                        />
                      }
                    </a>
                    <div class="min-w-0 grow">
                      <div class="flex flex-col justify-between gap-x-6 gap-y-1 sm:flex-row">
                        <div class="min-w-0">
                          <h2 class="font-semibold break-words">
                            <a [routerLink]="path(line.product)" class="hover:underline">{{
                              line.name
                            }}</a>
                          </h2>
                          @if (line.brand; as brand) {
                            <p class="text-sm text-ink-muted">
                              {{ brand.name }}
                              @if (line.netContent) {
                                <span> ({{ line.netContent }})</span>
                              }
                            </p>
                          }
                          <sp-bundle-parts
                            [parts]="line.components"
                            [bundles]="cart.quantityOf(line.requested)"
                          />
                          @if (line.availability !== 'AVAILABLE') {
                            <sp-availability [value]="line.availability" />
                          }
                        </div>
                        <p class="shrink-0 text-lg font-bold" [class.opacity-50]="quote.loading()">
                          {{ bs(line.lineTotal) }}
                        </p>
                      </div>
                      <div class="mt-2 flex flex-wrap items-center gap-x-5">
                        <sp-quantity
                          [label]="'Cantidad de ' + line.name"
                          [value]="cart.quantityOf(line.requested)"
                          (valueChange)="cart.set(line.requested, $event)"
                        />
                        @if (cart.quantityOf(line.requested) > 1) {
                          <span class="text-sm text-ink-muted">{{ bs(line.unitPrice) }} c/u</span>
                        }
                        <button
                          type="button"
                          class="btn-link"
                          [attr.aria-label]="'Quitar ' + line.name"
                          (click)="cart.remove(line.requested)"
                        >
                          Quitar
                        </button>
                      </div>
                    </div>
                  </li>
                }
              </ul>
              <div class="mt-3 flex flex-wrap justify-between gap-x-6">
                <a routerLink="/productos" class="btn-link">Seguir comprando</a>
                <button type="button" class="btn-link" (click)="clearing.set(true)">
                  Vaciar carrito
                </button>
              </div>
            </div>

            <section
              class="rounded-brand bg-primary-soft p-6 lg:sticky lg:top-6"
              aria-labelledby="resumen"
            >
              <h2 id="resumen" class="text-xl font-bold">Resumen</h2>
              <dl class="mt-4 space-y-2">
                <div class="flex justify-between gap-4">
                  <dt>Subtotal</dt>
                  <dd
                    class="text-xl font-bold"
                    data-testid="subtotal"
                    [class.opacity-50]="quote.loading()"
                  >
                    {{ bs(current.subtotal) }}
                  </dd>
                </div>
                <div class="flex justify-between gap-4">
                  <dt>Envío</dt>
                  <dd class="text-right text-ink-muted">Lo acordamos por WhatsApp</dd>
                </div>
              </dl>
              @if (soldOut().length) {
                <p class="mt-5">
                  {{
                    soldOut().length === 1
                      ? '«' + soldOut()[0].name + '» está agotado. Quítalo para continuar.'
                      : 'Hay productos agotados. Quítalos para continuar.'
                  }}
                </p>
                <button type="button" class="btn btn-primary mt-3 w-full" (click)="removeSoldOut()">
                  Quitar lo agotado
                </button>
              } @else {
                <a routerLink="/checkout" class="btn btn-primary mt-5 w-full">Continuar</a>
                <p class="mt-3 text-sm">No necesitas una cuenta ni pagas nada todavía.</p>
              }
            </section>
          </div>
        } @else if (!quote.problem()) {
          <p role="status" class="mt-6 text-ink-muted">Consultando precios…</p>
        }
      }
    </div>

    @if (clearing()) {
      <sps-modal heading="¿Vaciar el carrito?" (dismissed)="clearing.set(false)">
        <p>Se quitarán todos los productos que agregaste.</p>
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="btn btn-secondary" (click)="clearing.set(false)">
            Cancelar
          </button>
          <button type="button" class="btn btn-danger" (click)="clear()">Vaciar carrito</button>
        </div>
      </sps-modal>
    }
  `,
})
export class CartPage {
  protected readonly cart = inject(Cart);
  private readonly origin = inject(SITE_ORIGIN);
  protected readonly bs = formatBs;
  protected readonly path = pathOf;
  protected readonly quote = quoteOf(this.cart.items);
  protected readonly clearing = signal(false);
  /** Lo que se quita desaparece al momento, sin esperar los precios nuevos. */
  protected readonly lines = computed(
    () =>
      this.quote.value()?.lines.filter(({ requested }) => this.cart.quantityOf(requested)) ?? [],
  );
  protected readonly soldOut = computed(() =>
    this.lines().filter(({ availability }) => availability === 'OUT_OF_STOCK'),
  );
  protected readonly inquiry = computed(() =>
    inquiryItems(this.cart.items(), this.quote.value(), this.origin),
  );

  constructor() {
    pageSeo(() => ({ title: 'Carrito' }));
    keepCartUpToDate(this.cart, this.quote.value);
  }

  protected removeSoldOut(): void {
    this.cart.remove(...this.soldOut().map(({ requested }) => requested));
  }

  protected clear(): void {
    this.clearing.set(false);
    this.cart.clear();
  }
}

/** Retira del carrito lo que ya no está en la tienda, con aviso, y sigue a los que cambiaron de dirección. */
export function keepCartUpToDate(cart: Cart, quote: () => Quote | null): void {
  effect(() => {
    const current = quote();
    untracked(() => {
      const gone = current?.missing.filter((id) => cart.quantityOf(id)) ?? [];
      if (gone.length) {
        cart.remove(...gone);
        cart.notices.update((notices) => [
          ...notices,
          gone.length === 1
            ? `Quitamos un ${isBundle(gone[0]) ? 'combo' : 'producto'} que ya no está en la tienda.`
            : `Quitamos ${gone.length} productos que ya no están en la tienda.`,
        ]);
      }
      for (const { requested, product } of current?.lines ?? []) {
        if (requested !== product && cart.quantityOf(requested)) {
          cart.rename(requested, product);
        }
      }
    });
  });
}

/** Con el nombre si se conoce; si no, con su dirección en la tienda. */
export function inquiryItems(
  items: { id: string; quantity: number }[],
  quote: Quote | null,
  origin: string,
): { quantity: number; label: string }[] {
  return items.map(({ id, quantity }) => {
    const line = quote?.lines.find(({ requested }) => requested === id);
    return {
      quantity,
      label: line
        ? line.name + (line.brand ? ` (${line.brand.name})` : '')
        : new URL(pathOf(id), origin).href,
    };
  });
}
