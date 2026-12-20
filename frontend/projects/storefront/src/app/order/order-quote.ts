import { Component, computed, inject, input, output } from '@angular/core';
import { Submission, formatBs } from 'shared';
import { Site, whatsappUrl } from '../core/site';
import { OrderAccess, OrderApi, OrderDetail, isOverdue } from './order-api';
import { formatDate, questionMessage } from './order-messages';

/** Cotización del vendedor: qué cambió, cuánto es y el botón para aceptarla. */
@Component({
  selector: 'sp-order-quote',
  host: { class: 'block' },
  template: `
    <section class="mt-8 rounded-brand bg-primary-soft p-6 sm:p-8" aria-labelledby="cotizacion">
      @if (overdue()) {
        <h2 id="cotizacion" class="text-title font-bold">Esta cotización venció</h2>
        <p class="mt-2 max-w-prose">
          Los precios y las existencias pueden haber cambiado. Escríbenos y te enviamos otra.
        </p>
      } @else {
        <h2 id="cotizacion" class="text-title font-bold">Revisa el total</h2>
        @if (order().quote?.message; as message) {
          <p class="mt-3 max-w-prose break-words whitespace-pre-line">{{ message }}</p>
        }
        @if (order().quote?.changes; as changes) {
          @if (changes.length) {
            <div class="mt-4">
              <p class="font-semibold">Es distinto de lo que pediste:</p>
              <ul class="mt-1 list-disc space-y-1 pl-5">
                @for (change of changes; track $index) {
                  <li>{{ change }}</li>
                }
              </ul>
            </div>
          }
        }
        <p class="mt-4 text-3xl font-bold" data-testid="amount">{{ bs(order().total!) }}</p>
        <p class="text-ink-muted">
          {{ bs(order().subtotal) }} en productos y {{ bs(order().shippingAmount!) }} de envío
        </p>
        <button
          type="button"
          class="btn btn-primary mt-5 text-lg"
          [disabled]="accepting.pending()"
          (click)="accept()"
        >
          {{ accepting.pending() ? 'Aceptando…' : 'Aceptar el total' }}
        </button>
        <p class="mt-3 max-w-prose text-sm">
          Puedes aceptarlo hasta el {{ date(order().expiresAt!) }}. Después te mostramos el QR para
          pagar.
        </p>
      }
      <div role="alert">
        @if (accepting.problem(); as problem) {
          <p class="alert alert-error mt-4">{{ problem.detail }}</p>
        }
      </div>
      @if (question(); as link) {
        <p class="mt-4">
          @if (!overdue()) {
            ¿Algo no está bien?
          }
          <a [href]="link" target="_blank" rel="noopener" class="link">Escríbenos por WhatsApp</a>
        </p>
      }
    </section>
  `,
})
export class OrderQuote {
  readonly order = input.required<OrderDetail>();
  readonly access = input.required<OrderAccess>();
  readonly changed = output<void>();
  private readonly api = inject(OrderApi);
  private readonly site = inject(Site);
  protected readonly bs = formatBs;
  protected readonly date = formatDate;
  protected readonly accepting = new Submission();
  protected readonly overdue = computed(() => isOverdue(this.order()));
  protected readonly question = computed(() => {
    const number = this.site.settings().whatsapp;
    return number && whatsappUrl(number, questionMessage(this.order().reference));
  });

  protected async accept(): Promise<void> {
    const { quote } = this.order();
    const accepted = await this.accepting.run(() =>
      this.api.accept(this.access(), quote!.revision),
    );
    // Un 409 significa que el pedido ya no está como se ve aquí.
    if (accepted || this.accepting.problem()?.status === 409) {
      this.changed.emit();
    }
  }
}
