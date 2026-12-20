import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DOCUMENT, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatBs } from 'shared';
import { ADMIN } from '../../core/api';
import { ORDER_STATUS, Order, customerChat } from '../../core/order-api';
import { AVAILABILITY } from '../../core/product-api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { OrderAction, OrderActionDialog } from './order-action-dialog';
import { OrderHistory } from './order-history';
import { OrderLinkDialog } from './order-link-dialog';
import { OrderQuoteForm } from './order-quote-form';

/** Un pedido y, arriba, el paso que le toca. Los botones dependen del estado y de los permisos. */
@Component({
  selector: 'spa-order-page',
  imports: [
    DatePipe,
    RouterLink,
    LoadState,
    OrderActionDialog,
    OrderHistory,
    OrderLinkDialog,
    OrderQuoteForm,
  ],
  template: `
    <a routerLink="/pedidos" class="btn-link">← Pedidos</a>
    <spa-load-state [resource]="resource" />
    @if (current(); as data) {
      <h1 class="text-2xl font-semibold">{{ data.order.reference }}</h1>
      <p class="mt-1">
        <strong data-testid="order-status">{{ labels[data.order.status] }}</strong>
        <span class="text-ink-muted"> desde el {{ data.history.at(-1)?.createdAt | date }}</span>
      </p>
      <p role="status" [class]="notice() ? 'alert alert-success mt-4 max-w-4xl' : ''">
        {{ notice() }}
      </p>

      <div class="mt-6 grid max-w-5xl items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <div class="space-y-6">
          <section class="card" aria-labelledby="paso">
            <h2 id="paso" class="text-lg font-semibold">{{ step().title }}</h2>
            <p class="mt-1 text-ink-muted">{{ step().text }}</p>
            @if (data.order.expiresAt; as expiresAt) {
              <p class="mt-1" [class.text-danger]="overdue()">
                {{ overdue() ? 'El plazo terminó' : 'El plazo termina' }} el {{ expiresAt | date }}.
              </p>
            }
            @if (data.order.total; as total) {
              <p class="mt-3 text-2xl font-semibold" data-testid="order-total">{{ bs(total) }}</p>
            }
            @if (quoting()) {
              <spa-order-quote-form
                class="mt-5"
                [data]="data"
                (saved)="
                  update($event, 'Cotización enviada. Avísale al cliente para que la acepte.')
                "
                (cancelled)="quoting.set(false)"
                (reload)="reload()"
              />
            } @else {
              <div class="mt-5 flex flex-wrap gap-2 empty:hidden">
                @for (action of actions(); track action) {
                  <button
                    type="button"
                    class="btn"
                    [class]="
                      $first && action !== 'refund' && !overdue() ? 'btn-primary' : 'btn-secondary'
                    "
                    (click)="start(action)"
                  >
                    {{ actionLabels[action] }}
                  </button>
                }
                @if (chat(); as link) {
                  <a [href]="link" target="_blank" rel="noopener" class="btn btn-secondary"
                    >Avisar por WhatsApp</a
                  >
                }
              </div>
            }
          </section>

          <section class="card" aria-labelledby="pedido">
            <h2 id="pedido" class="text-lg font-semibold">Lo que pidió</h2>
            <ul class="mt-3 divide-y divide-ink/10">
              @for (item of data.requested; track item.productId ?? item.bundleId) {
                <li class="flex justify-between gap-4 py-3">
                  <div class="min-w-0 break-words">
                    <p class="font-medium">{{ item.quantity }} × {{ item.name }}</p>
                    <p class="text-sm text-ink-muted">
                      {{ item.brandName ?? 'Combo' }}, {{ item.sku }}
                    </p>
                    @if (item.components.length) {
                      <p class="mt-1 text-sm">
                        {{ item.quantity > 1 ? 'Cada combo lleva:' : 'El combo lleva:' }}
                      </p>
                      <ul class="list-disc pl-5 text-sm">
                        @for (part of item.components; track part.sku + part.brandName) {
                          <li>
                            {{ part.quantity }} × {{ part.name }}
                            <span class="text-ink-muted"
                              >({{ part.brandName }}, {{ part.sku }})</span
                            >
                          </li>
                        }
                      </ul>
                    }
                    @if (item.contentChanged) {
                      <p class="text-sm text-warning">
                        El combo cambió después del pedido. Aquí ves lo que pidió y a qué precio.
                      </p>
                    } @else if (!item.currentPrice) {
                      <p class="text-sm text-warning">Ya no está en la tienda.</p>
                    } @else if (item.currentAvailability !== 'AVAILABLE') {
                      <p class="text-sm text-warning">
                        {{ availability[item.currentAvailability!] }}
                      </p>
                    }
                  </div>
                  <div class="shrink-0 text-right">
                    <p>{{ bs(item.unitPrice) }} c/u</p>
                    @if (item.currentPrice && item.currentPrice !== item.unitPrice) {
                      <p class="text-sm text-warning">Hoy: {{ bs(item.currentPrice) }}</p>
                    }
                  </div>
                </li>
              }
            </ul>
          </section>
          <spa-order-history [data]="data" />
        </div>

        <section class="card" aria-labelledby="cliente">
          <h2 id="cliente" class="text-lg font-semibold">Cliente</h2>
          <dl class="mt-3 space-y-3">
            @for (item of contact(); track item.label) {
              <div>
                <dt class="text-sm text-ink-muted">{{ item.label }}</dt>
                <dd class="break-words whitespace-pre-line">{{ item.value }}</dd>
              </div>
            }
          </dl>
          @if (session.has('orders.confirm')) {
            <h3 class="mt-6 font-semibold">Enlace privado</h3>
            <p class="mt-1 text-sm text-ink-muted">
              @if (data.linkExpiresAt; as expires) {
                {{ isPast(expires) ? 'Venció' : 'Sirve hasta' }} el {{ expires | date }}.
              }
              Si el cliente lo perdió, crea otro y envíaselo.
            </p>
            <button type="button" class="btn btn-secondary mt-3" (click)="linking.set(true)">
              Crear otro enlace
            </button>
          }
        </section>
      </div>

      @if (asking(); as action) {
        <spa-order-action-dialog
          [data]="data"
          [action]="action"
          (done)="update($event.order, $event.notice)"
          (closed)="asking.set(null)"
          (reload)="reload()"
        />
      }
      @if (linking()) {
        <spa-order-link-dialog
          [data]="data"
          (created)="current.set($event)"
          (closed)="linking.set(false)"
          (reload)="reload()"
        />
      }
    }
  `,
})
export class OrderPage {
  readonly id = input.required<string>();
  protected readonly session = inject(Session);
  private readonly origin = inject(DOCUMENT).location.origin;
  protected readonly resource = httpResource<Order>(
    () => `${ADMIN}/orders/${encodeURIComponent(this.id())}`,
  );
  protected readonly current = linkedSignal(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );
  protected readonly notice = signal('');
  protected readonly quoting = signal(false);
  protected readonly linking = signal(false);
  protected readonly asking = signal<OrderAction | null>(null);
  protected readonly labels = ORDER_STATUS;
  protected readonly availability = AVAILABILITY;
  protected readonly bs = formatBs;
  protected readonly isPast = (iso: string) => Date.parse(iso) <= Date.now();
  protected readonly actionLabels: Record<OrderAction | 'quote', string> = {
    quote: 'Preparar cotización',
    pay: 'Registrar pago',
    ship: 'Registrar envío',
    deliver: 'Registrar entrega',
    refund: 'Registrar devolución',
    expire: 'Marcar como vencido',
    cancel: 'Cancelar pedido',
  };

  protected readonly overdue = computed(() => {
    const expiresAt = this.current()?.order.expiresAt;
    return !!expiresAt && this.isPast(expiresAt);
  });

  protected readonly step = computed(() => {
    const data = this.current();
    switch (data?.order.status) {
      case 'PENDING_CONFIRMATION':
        return {
          title: 'Confirma existencias y envío',
          text: 'Revisa qué puedes entregar, agrega el costo del envío y envía el total al cliente.',
        };
      case 'PENDING_ACCEPTANCE':
        return {
          title: 'Falta que el cliente acepte',
          text: 'Ve el total en su enlace o en su cuenta. Al aceptarlo, ve cómo pagar.',
        };
      case 'CONFIRMED':
        return {
          title: 'Falta el pago',
          text: 'Regístralo solo después de ver en el banco el abono completo o de recibir el efectivo. Un comprobante no basta.',
        };
      case 'PAID':
        return { title: 'Prepara la entrega', text: 'El pago está verificado.' };
      case 'SHIPPED':
        return { title: 'Va en camino', text: 'Registra la entrega cuando el cliente lo reciba.' };
      case 'DELIVERED':
        return { title: 'Pedido entregado', text: 'No queda nada pendiente.' };
      case 'REFUNDED':
        return { title: 'Pago devuelto', text: 'Este pedido terminó.' };
      case 'EXPIRED':
        return {
          title: 'Pedido vencido',
          text: 'Si el cliente todavía lo quiere, debe pedir de nuevo.',
        };
      default:
        return { title: 'Pedido cancelado', text: 'Este pedido terminó.' };
    }
  });

  protected readonly actions = computed(() => {
    const status = this.current()?.order.status;
    const unpaid =
      status === 'PENDING_CONFIRMATION' ||
      status === 'PENDING_ACCEPTANCE' ||
      status === 'CONFIRMED';
    const allowed: [OrderAction | 'quote', string, boolean][] = [
      ['pay', 'payments.verify', status === 'CONFIRMED'],
      ['quote', 'orders.confirm', unpaid],
      ['ship', 'orders.ship', status === 'PAID'],
      ['deliver', 'orders.deliver', status === 'PAID' || status === 'SHIPPED'],
      [
        'refund',
        'payments.refund',
        status === 'PAID' || status === 'SHIPPED' || status === 'DELIVERED',
      ],
      ['expire', 'orders.expire', unpaid && this.overdue()],
      ['cancel', 'orders.cancel', unpaid],
    ];
    return allowed
      .filter(([, permission, possible]) => possible && this.session.has(permission))
      .map(([action]) => action);
  });

  /** Mensaje según el paso. El enlace privado no va aquí: el cliente ya lo tiene. */
  protected readonly chat = computed(() => {
    const data = this.current();
    if (!data) {
      return null;
    }
    const { reference, status, contactName, contactPhone, delivery, total } = data.order;
    const greeting = contactName ? `Hola, ${contactName}.` : 'Hola.';
    const where = data.withAccount
      ? `${this.origin}/mi-cuenta/pedidos/${data.id}`
      : 'el enlace privado que te dio la página al pedir';
    const text: Partial<Record<typeof status, string>> = {
      PENDING_CONFIRMATION: `Te escribo por tu pedido ${reference}.`,
      PENDING_ACCEPTANCE: `Ya tenemos el total de tu pedido ${reference}: ${total && formatBs(total)} con envío. Revísalo y acéptalo en ${where}.`,
      CONFIRMED: `Tu pedido ${reference} está confirmado: ${total && formatBs(total)}. Puedes ver cómo pagar en ${where}.`,
      PAID: `Recibimos el pago de tu pedido ${reference}. Estamos preparando la entrega.`,
      SHIPPED: `Tu pedido ${reference} está en camino.`,
    };
    const message = text[status];
    return message
      ? customerChat(contactPhone ?? delivery?.phone ?? null, `${greeting} ${message}`)
      : null;
  });

  protected readonly contact = computed(() => {
    const data = this.current();
    if (!data) {
      return [];
    }
    const { city, contactName, contactPhone, delivery, note } = data.order;
    return [
      { label: 'Nombre', value: contactName },
      { label: 'Teléfono', value: contactPhone },
      { label: 'Ciudad', value: city },
      {
        label: 'Entrega',
        value:
          delivery &&
          [delivery.recipient, delivery.address, delivery.reference, delivery.phone]
            .filter(Boolean)
            .join('\n'),
      },
      { label: 'Nota', value: note },
      { label: 'Cómo pidió', value: data.withAccount ? 'Con su cuenta' : 'Como invitado' },
    ].filter((item) => item.value);
  });

  protected start(action: OrderAction | 'quote'): void {
    this.notice.set('');
    if (action === 'quote') {
      this.quoting.set(true);
    } else {
      this.asking.set(action);
    }
  }

  protected update(order: Order, notice: string): void {
    this.current.set(order);
    this.quoting.set(false);
    this.asking.set(null);
    this.notice.set(notice);
  }

  protected reload(): void {
    this.quoting.set(false);
    this.linking.set(false);
    this.asking.set(null);
    this.resource.reload();
  }
}
