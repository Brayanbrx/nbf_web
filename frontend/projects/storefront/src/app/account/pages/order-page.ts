import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Submission, formatBs } from 'shared';
import { Cart, bundleId } from '../../order/cart';
import { OrderApi, OrderDetail, ReorderLine, orderOf, withAccount } from '../../order/order-api';
import { OrderView } from '../../order/order-view';

@Component({
  selector: 'sp-order-page',
  imports: [OrderView, RouterLink],
  template: `
    <div class="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <p class="mb-2">
        <a routerLink="/mi-cuenta/pedidos" class="btn-link">Volver a mis pedidos</a>
      </p>
      @if (problem(); as problem) {
        <h1 class="text-headline font-bold text-primary">
          {{ missing() ? 'Este pedido no está en tu cuenta' : 'No pudimos abrir tu pedido' }}
        </h1>
        @if (!missing()) {
          <p class="mt-4 text-lg text-ink-muted" role="alert">{{ problem.detail }}</p>
          <button type="button" class="btn btn-primary mt-6" (click)="request.reload()">
            Reintentar
          </button>
        }
      } @else if (request.value(); as order) {
        <sp-order-view [order]="order" [access]="access()" (changed)="request.reload()">
          <section class="mt-8" aria-labelledby="repetir">
            <h2 id="repetir" class="text-xl font-bold">Volver a comprar</h2>
            <p class="mt-1 max-w-prose">
              Agrega estos productos a tu carrito, con los precios de hoy. No envía ningún pedido.
            </p>
            <button
              type="button"
              class="btn btn-secondary mt-3"
              [disabled]="reordering.pending()"
              (click)="reorder()"
            >
              Agregar al carrito
            </button>
            <div role="alert">
              @if (reordering.problem(); as problem) {
                <p class="alert alert-error mt-3">{{ problem.detail }}</p>
              }
              @if (nothing()) {
                <p class="alert alert-info mt-3">
                  Ahora no se puede pedir ninguno de estos productos.
                </p>
              }
            </div>
          </section>
        </sp-order-view>
      } @else {
        <p role="status" class="text-ink-muted">Cargando tu pedido…</p>
      }
    </div>
  `,
})
export class OrderPage {
  readonly id = input.required<string>();
  private readonly cart = inject(Cart);
  private readonly api = inject(OrderApi);
  private readonly router = inject(Router);
  protected readonly access = computed(() => withAccount(this.id()));
  protected readonly request = orderOf<OrderDetail>(this.access);
  protected readonly problem = this.request.problem;
  protected readonly missing = computed(() => [400, 404].includes(this.problem()?.status ?? 0));
  protected readonly reordering = new Submission();
  protected readonly nothing = signal(false);

  protected async reorder(): Promise<void> {
    let lines: ReorderLine[] = [];
    this.nothing.set(false);
    if (!(await this.reordering.run(async () => (lines = await this.api.reorder(this.id()))))) {
      return;
    }
    const { added, notices } = reorderInto(this.cart, lines);
    if (added) {
      this.cart.notices.set(notices);
      await this.router.navigate(['/carrito']);
    } else {
      this.nothing.set(true);
    }
  }
}

/** Lleva al carrito lo que hoy se puede pedir y explica cada diferencia con el pedido anterior. */
export function reorderInto(cart: Cart, lines: ReorderLine[]) {
  const notices: string[] = [];
  let added = 0;
  for (const line of lines) {
    const { name, quantity, previousPrice, unitPrice, availability } = line;
    if (!line.product || !unitPrice) {
      notices.push(`«${name}» ya no está en la tienda.`);
    } else if (availability === 'OUT_OF_STOCK') {
      notices.push(`«${name}» está agotado.`);
    } else {
      const id = line.type === 'BUNDLE' ? bundleId(line.product) : line.product;
      // Pulsarlo dos veces no duplica lo que ya está.
      const missing = quantity - cart.quantityOf(id);
      if (missing > 0 && cart.add(id, missing) === 'LINE_LIMIT') {
        notices.push(`«${name}» no cabe: tu carrito ya tiene el máximo de productos.`);
        continue;
      }
      added++;
      if (line.contentChanged) {
        notices.push(
          `«${name}» ahora lleva otros productos y cuesta ${formatBs(unitPrice)}. Revísalo antes de pedirlo.`,
        );
      } else if (unitPrice !== previousPrice) {
        notices.push(
          `«${name}» ahora cuesta ${formatBs(unitPrice)} (antes, ${formatBs(previousPrice)}).`,
        );
      }
    }
  }
  return { added, notices };
}
