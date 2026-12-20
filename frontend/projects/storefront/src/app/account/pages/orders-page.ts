import { httpResource } from '@angular/common/http';
import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatBs, toProblem } from 'shared';
import { OWN_ORDERS, OrderSummary } from '../../order/order-api';
import { ORDER_STATUS, countOf, formatDate } from '../../order/order-messages';
import { AccountLayout } from '../account-layout';

const SIZE = 10;

@Component({
  selector: 'sp-orders-page',
  imports: [AccountLayout, RouterLink],
  template: `
    <sp-account-layout heading="Mis pedidos" [wide]="true">
      <p><a routerLink="/mi-cuenta" class="btn-link">Volver a mi cuenta</a></p>
      @if (problem(); as problem) {
        <div class="alert alert-error mt-4" role="alert">
          <p>{{ problem.detail }}</p>
          <button type="button" class="btn-link" (click)="orders.reload()">Reintentar</button>
        </div>
      } @else if (result(); as result) {
        @if (result.items.length) {
          <ul class="mt-2 divide-y divide-ink/15 border-y border-ink/15">
            @for (order of result.items; track order.id) {
              <li class="relative flex flex-wrap justify-between gap-x-6 gap-y-1 py-4">
                <div>
                  <h2 class="text-lg font-semibold">
                    <a
                      [routerLink]="['/mi-cuenta/pedidos', order.id]"
                      class="text-primary after:absolute after:inset-0 hover:underline"
                      >{{ order.reference }}</a
                    >
                  </h2>
                  <p class="text-ink-muted">{{ date(order.createdAt) }}</p>
                </div>
                <div class="sm:text-right">
                  <p class="font-medium">{{ statuses[order.status].label }}</p>
                  <p class="text-ink-muted">
                    {{ count(order.products, 'producto', 'productos') }},
                    {{ bs(order.total ?? order.subtotal) }}{{ order.total ? '' : ' sin envío' }}
                  </p>
                </div>
              </li>
            }
          </ul>
          @if (pages() > 1) {
            <nav class="mt-4 flex items-center justify-between gap-4" aria-label="Páginas">
              @if (page() > 0) {
                <a
                  [routerLink]="[]"
                  [queryParams]="{ pagina: page() || null }"
                  class="btn btn-secondary"
                  >Anteriores</a
                >
              }
              <span class="text-ink-muted">Página {{ page() + 1 }} de {{ pages() }}</span>
              @if (page() + 1 < pages()) {
                <a
                  [routerLink]="[]"
                  [queryParams]="{ pagina: page() + 2 }"
                  class="btn btn-secondary"
                  >Siguientes</a
                >
              }
            </nav>
          }
        } @else {
          <p class="mt-4 max-w-prose text-ink-muted">
            Aquí verás los pedidos que envíes con tu cuenta. Los que hiciste como invitado se abren
            con su enlace.
          </p>
          <a routerLink="/productos" class="btn btn-primary mt-6">Ver productos</a>
        }
      } @else {
        <p role="status" class="mt-4 text-ink-muted">Cargando pedidos…</p>
      }
    </sp-account-layout>
  `,
})
export class OrdersPage {
  /** Empieza en 1, como se ve en la página. */
  readonly pagina = input<string>();
  protected readonly page = computed(() =>
    Math.max(0, (Math.trunc(Number(this.pagina())) || 1) - 1),
  );
  protected readonly orders = httpResource<{ items: OrderSummary[]; total: number }>(
    () => `${OWN_ORDERS}?page=${this.page()}&size=${SIZE}`,
  );
  protected readonly result = computed(() =>
    this.orders.hasValue() ? this.orders.value() : undefined,
  );
  protected readonly pages = computed(() => Math.ceil((this.result()?.total ?? 0) / SIZE));
  protected readonly problem = computed(() => {
    const error = this.orders.error();
    return error ? toProblem(error) : null;
  });
  protected readonly statuses = ORDER_STATUS;
  protected readonly bs = formatBs;
  protected readonly date = formatDate;
  protected readonly count = countOf;
}
