import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { formatBs } from 'shared';
import { Site, whatsappUrl } from '../core/site';
import { BundleParts } from './bundle-parts';
import { OrderAccess, OrderDetail } from './order-api';
import { ORDER_EVENT, ORDER_STATUS, formatDate, orderMessage } from './order-messages';
import { OrderPayment } from './order-payment';
import { OrderQuote } from './order-quote';

/** Un pedido, igual con el enlace privado que desde la cuenta. Arriba va siempre lo que toca hacer ahora. */
@Component({
  selector: 'sp-order-view',
  imports: [BundleParts, OrderPayment, OrderQuote],
  host: { class: 'block' },
  template: `
    <h1 class="text-headline font-bold text-primary">Pedido {{ order().reference }}</h1>
    <p class="mt-2 text-lg" role="status">
      <strong data-testid="status">{{ status().label }}.</strong> {{ status().text }}
    </p>
    <p class="text-ink-muted">Enviado el {{ date(order().createdAt) }}.</p>

    <div #next tabindex="-1" class="outline-none">
      @switch (order().status) {
        @case ('PENDING_CONFIRMATION') {
          <section
            class="mt-8 rounded-brand bg-primary-soft p-6 sm:p-8"
            aria-labelledby="siguiente"
          >
            <h2 id="siguiente" class="text-title font-bold">Falta un paso: escríbenos</h2>
            @if (link(); as link) {
              <p class="mt-2 max-w-prose">
                Guardamos tu pedido. Envíanoslo por WhatsApp y te respondemos con las existencias,
                el costo del envío y el total. Pagas solo si estás de acuerdo.
              </p>
              <a [href]="link" target="_blank" rel="noopener" class="btn btn-primary mt-5 text-lg"
                >Enviar por WhatsApp</a
              >
            } @else {
              <p class="mt-2 max-w-prose">
                Guardamos tu pedido. Comunícate con nosotros e indícanos la referencia
                <strong>{{ order().reference }}</strong>.
              </p>
            }
            @if (order().expiresAt; as expiresAt) {
              <p class="mt-4 text-sm">
                Si no llegamos a confirmarlo, vence el {{ date(expiresAt) }}.
              </p>
            }
          </section>
        }
        @case ('PENDING_ACCEPTANCE') {
          <sp-order-quote [order]="order()" [access]="access()" (changed)="reload()" />
        }
        @case ('CONFIRMED') {
          <sp-order-payment [order]="order()" [access]="access()" />
        }
      }
    </div>
    @if (shippingNote(); as note) {
      <section class="mt-8 rounded-brand bg-primary-soft p-6" aria-labelledby="envio">
        <h2 id="envio" class="text-xl font-bold">Datos del envío</h2>
        <p class="mt-1 break-words whitespace-pre-line">{{ note }}</p>
      </section>
    }
    <ng-content />

    <section class="mt-10" aria-labelledby="productos">
      <h2 id="productos" class="text-xl font-bold">Productos</h2>
      <ul class="mt-3 divide-y divide-ink/15 border-y border-ink/15">
        @for (item of order().items; track $index) {
          <li class="flex justify-between gap-4 py-4">
            <div class="min-w-0">
              <p class="font-medium break-words">{{ item.quantity }} × {{ item.name }}</p>
              @if (item.brandName) {
                <p class="text-sm text-ink-muted">
                  {{ item.brandName }}
                  @if (item.netContent) {
                    <span> ({{ item.netContent }})</span>
                  }
                </p>
              }
              <sp-bundle-parts [parts]="item.components" [bundles]="item.quantity" />
              @if (item.availability === 'ON_REQUEST') {
                <p class="text-sm text-warning">A pedido</p>
              }
            </div>
            <div class="shrink-0 text-right">
              <p class="font-medium">{{ bs(item.lineTotal) }}</p>
              @if (item.quantity > 1) {
                <p class="text-sm text-ink-muted">{{ bs(item.unitPrice) }} c/u</p>
              }
            </div>
          </li>
        }
      </ul>
      <dl class="mt-4 space-y-1 sm:ml-auto sm:max-w-xs">
        <div class="flex justify-between gap-4">
          <dt>Subtotal</dt>
          <dd [class.font-bold]="!order().total" data-testid="subtotal">
            {{ bs(order().subtotal) }}
          </dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt>Envío</dt>
          <dd>{{ order().shippingAmount ? bs(order().shippingAmount!) : 'Por acordar' }}</dd>
        </div>
        @if (order().total; as total) {
          <div class="flex justify-between gap-4 text-lg font-bold">
            <dt>Total</dt>
            <dd data-testid="total">{{ bs(total) }}</dd>
          </div>
        }
      </dl>
    </section>

    <section class="mt-10" aria-labelledby="datos">
      <h2 id="datos" class="text-xl font-bold">Datos del pedido</h2>
      <dl class="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-[auto_1fr]">
        @for (item of data(); track item.label) {
          <dt class="text-ink-muted">{{ item.label }}</dt>
          <dd class="mb-2 break-words whitespace-pre-line sm:mb-0">{{ item.value }}</dd>
        }
      </dl>
    </section>

    @if (order().history.length > 1) {
      <section class="mt-10" aria-labelledby="historial">
        <h2 id="historial" class="text-xl font-bold">Historial</h2>
        <ol class="mt-3 space-y-2">
          @for (step of order().history; track $index) {
            <li class="flex flex-wrap justify-between gap-x-6">
              <span>{{ events[step.status] }}</span>
              <span class="text-ink-muted">{{ date(step.createdAt) }}</span>
            </li>
          }
        </ol>
      </section>
    }
  `,
})
export class OrderView {
  readonly order = input.required<OrderDetail>();
  readonly access = input.required<OrderAccess>();
  /** El pedido cambió en el servidor y hay que volver a pedirlo. */
  readonly changed = output<void>();
  private readonly site = inject(Site);
  private readonly next = viewChild.required<ElementRef<HTMLElement>>('next');
  private acted = false;
  protected readonly bs = formatBs;
  protected readonly date = formatDate;
  protected readonly events = ORDER_EVENT;
  protected readonly status = computed(() => ORDER_STATUS[this.order().status]);
  protected readonly shippingNote = computed(
    () => this.order().history.find((step) => step.note)?.note,
  );

  protected readonly link = computed(() => {
    const number = this.site.settings().whatsapp;
    return number && whatsappUrl(number, orderMessage(this.site.name(), this.order()));
  });
  protected readonly data = computed(() => {
    const { city, contactName, contactPhone, delivery, note } = this.order();
    return [
      { label: 'Ciudad', value: city },
      { label: 'Nombre', value: contactName },
      { label: 'Teléfono', value: contactPhone },
      {
        label: 'Entrega',
        value:
          delivery &&
          [delivery.recipient, delivery.address, delivery.reference, delivery.phone]
            .filter(Boolean)
            .join('\n'),
      },
      { label: 'Nota', value: note },
    ].filter((item) => item.value);
  });

  constructor() {
    // El botón que se pulsó ya no está: el foco pasa a lo que toca hacer ahora.
    effect(() => {
      if (this.status() && this.acted) {
        this.acted = false;
        setTimeout(() => this.next().nativeElement.focus());
      }
    });
  }

  protected reload(): void {
    this.acted = true;
    this.changed.emit();
  }
}
