import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, inject, input, linkedSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { formatBs } from 'shared';
import { ADMIN, Page } from '../../core/api';
import { ORDER_STATUS, OrderStatus, OrderSummary } from '../../core/order-api';
import { LoadState } from '../../layout/load-state';
import { Pagination } from '../../layout/pagination';

@Component({
  selector: 'spa-orders-page',
  imports: [DatePipe, RouterLink, LoadState, Pagination],
  template: `
    <h1 class="text-2xl font-semibold">Pedidos</h1>
    <form
      class="mt-6 grid max-w-3xl items-end gap-3 sm:grid-cols-[2fr_1fr_auto]"
      role="search"
      (submit)="search($event, text.value, state.value)"
    >
      <div>
        <label for="q" class="field-label">Buscar por referencia, nombre, teléfono o ciudad</label>
        <input
          #text
          id="q"
          type="search"
          class="input"
          autocomplete="off"
          maxlength="100"
          [value]="q()"
        />
      </div>
      <div>
        <label for="estado" class="field-label">Estado</label>
        <select #state id="estado" class="input" (change)="search($event, text.value, state.value)">
          <option value="">Todos</option>
          @for (option of statuses; track option.value) {
            <option [value]="option.value" [selected]="option.value === estado()">
              {{ option.label }}
            </option>
          }
        </select>
      </div>
      <button class="btn btn-secondary">Buscar</button>
    </form>

    <div class="mt-6">
      <spa-load-state [resource]="orders" />
      @if (orders.hasValue()) {
        @if (orders.value(); as data) {
          @if (data.items.length) {
            <ul
              class="divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10"
              [attr.aria-busy]="orders.isLoading()"
            >
              @for (order of data.items; track order.id) {
                <li
                  class="grid gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[1fr_1.5fr_1fr_1fr] sm:items-center"
                >
                  <div>
                    <a [routerLink]="['/pedidos', order.id]" class="link font-medium">{{
                      order.reference
                    }}</a>
                    <p class="text-sm text-ink-muted">{{ order.createdAt | date }}</p>
                  </div>
                  <div class="min-w-0 break-words">
                    <p>{{ order.contactName ?? 'Sin nombre' }}</p>
                    <p class="text-sm text-ink-muted">{{ order.city }}</p>
                  </div>
                  <div>
                    <p>{{ bs(order.total ?? order.subtotal) }}</p>
                    <p class="text-sm text-ink-muted">
                      {{ order.products }} {{ order.products === 1 ? 'producto' : 'productos'
                      }}{{ order.total ? '' : ', sin envío' }}
                    </p>
                  </div>
                  <div>
                    <p class="font-medium">{{ labels[order.status] }}</p>
                    @if (order.expiresAt; as expiresAt) {
                      <p
                        class="text-sm"
                        [class]="isPast(expiresAt) ? 'font-medium text-danger' : 'text-ink-muted'"
                      >
                        {{ isPast(expiresAt) ? 'Venció' : 'Hasta' }} el {{ expiresAt | date }}
                      </p>
                    }
                  </div>
                </li>
              }
            </ul>
            <spa-pagination [data]="data" (moved)="page.set($event)" />
          } @else {
            <p class="card" role="status">
              {{
                q() || estado()
                  ? 'Ningún pedido coincide con lo que buscas.'
                  : 'Todavía no hay pedidos.'
              }}
            </p>
          }
        }
      }
    </div>
  `,
})
export class OrdersPage {
  /** La búsqueda está en la dirección: al volver de un pedido, la lista sigue igual. */
  readonly q = input('', { transform: (value?: string) => value ?? '' });
  readonly estado = input('', { transform: (value?: string) => value ?? '' });
  private readonly router = inject(Router);
  protected readonly page = linkedSignal({
    source: () => [this.q(), this.estado()],
    computation: () => 0,
  });
  protected readonly orders = httpResource<Page<OrderSummary>>(() => ({
    url: `${ADMIN}/orders`,
    params: { q: this.q(), status: this.estado(), page: this.page() },
  }));
  protected readonly labels = ORDER_STATUS;
  protected readonly statuses = Object.entries(ORDER_STATUS).map(([value, label]) => ({
    value: value as OrderStatus,
    label,
  }));
  protected readonly bs = formatBs;
  protected readonly isPast = (iso: string) => Date.parse(iso) <= Date.now();

  protected search(event: Event, text: string, status: string): void {
    event.preventDefault();
    void this.router.navigate([], {
      queryParams: { q: text.trim() || null, estado: status || null },
    });
  }
}
