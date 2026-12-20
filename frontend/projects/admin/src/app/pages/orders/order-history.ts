import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { formatBs } from 'shared';
import { ORDER_STATUS, Order } from '../../core/order-api';

const ACTORS = {
  GUEST: 'Cliente, con su enlace',
  CUSTOMER: 'Cliente, con su cuenta',
  ADMIN: 'Panel',
  SYSTEM: 'Automático',
};

/** Cotizaciones, pagos e historial de un pedido. */
@Component({
  selector: 'spa-order-history',
  imports: [DatePipe],
  host: { class: 'block space-y-6' },
  template: `
    @if (data().quotes.length) {
      <section class="card" aria-labelledby="cotizaciones">
        <h2 id="cotizaciones" class="text-lg font-semibold">Cotizaciones</h2>
        <ul class="mt-3 divide-y divide-ink/10">
          @for (quote of data().quotes; track quote.revision) {
            <li class="py-3">
              <div class="flex flex-wrap justify-between gap-x-4">
                <p class="font-medium">
                  N.º {{ quote.revision }}:
                  {{ quote.replacedAt ? 'reemplazada' : quote.acceptedAt ? 'aceptada' : 'enviada' }}
                </p>
                <p class="font-medium">{{ bs(quote.total) }}</p>
              </div>
              <p class="text-sm text-ink-muted">
                {{ quote.createdBy }}, {{ quote.createdAt | date }}
              </p>
              <ul class="mt-2 text-sm">
                @for (item of quote.items; track $index) {
                  <li class="flex justify-between gap-4">
                    <span class="min-w-0 break-words">{{ item.quantity }} × {{ item.name }}</span>
                    <span class="shrink-0">{{ bs(item.lineTotal) }}</span>
                  </li>
                }
                <li class="flex justify-between gap-4">
                  <span>Envío</span><span>{{ bs(quote.shippingAmount) }}</span>
                </li>
              </ul>
              @if (quote.message) {
                <p class="mt-2 text-sm break-words whitespace-pre-line">«{{ quote.message }}»</p>
              }
            </li>
          }
        </ul>
      </section>
    }
    @if (data().payments?.length) {
      <section class="card" aria-labelledby="pagos">
        <h2 id="pagos" class="text-lg font-semibold">Pagos</h2>
        <ul class="mt-3 divide-y divide-ink/10">
          @for (payment of data().payments; track payment.kind) {
            <li class="py-3">
              <div class="flex justify-between gap-4 font-medium">
                <p>{{ payment.kind === 'REFUND' ? 'Devolución' : 'Pago verificado' }}</p>
                <p>{{ bs(payment.amount) }}</p>
              </div>
              <p class="text-sm break-words text-ink-muted">
                {{ payment.method === 'CASH' ? 'En efectivo' : 'Por banco' }}.
                {{ payment.recordedBy }}, {{ payment.recordedAt | date }}
                @if (payment.bankReference) {
                  <span class="block">Operación {{ payment.bankReference }}</span>
                }
              </p>
              @if (payment.note) {
                <p class="text-sm break-words">{{ payment.note }}</p>
              }
            </li>
          }
        </ul>
      </section>
    }
    <section class="card" aria-labelledby="historial">
      <h2 id="historial" class="text-lg font-semibold">Historial</h2>
      <ol class="mt-3 space-y-3">
        @for (event of data().history; track $index) {
          <li>
            <div class="flex flex-wrap justify-between gap-x-4">
              <p>{{ labels[event.status] }}</p>
              <p class="text-sm text-ink-muted">{{ event.createdAt | date }}</p>
            </div>
            <p class="text-sm text-ink-muted">{{ event.actor ?? actors[event.actorType] }}</p>
            @if (event.reason) {
              <p class="text-sm break-words whitespace-pre-line">{{ event.reason }}</p>
            }
          </li>
        }
      </ol>
    </section>
  `,
})
export class OrderHistory {
  readonly data = input.required<Order>();
  protected readonly bs = formatBs;
  protected readonly labels = ORDER_STATUS;
  protected readonly actors = ACTORS;
}
