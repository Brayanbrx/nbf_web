import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Submission, formatBs } from 'shared';
import { Site, whatsappUrl } from '../core/site';
import { OrderAccess, OrderApi, OrderDetail, isOverdue } from './order-api';
import { formatDate, questionMessage, receiptMessage } from './order-messages';

/**
 * Pago con el QR de cobro. La imagen se pide con la misma autorización que el pedido y solo vive en la memoria
 * de la página. Enviar el comprobante no cambia el estado: el pago lo verifica una persona en el banco.
 */
@Component({
  selector: 'sp-order-payment',
  host: { class: 'block' },
  template: `
    <section class="mt-8 rounded-brand bg-primary-soft p-6 sm:p-8" aria-labelledby="pago">
      @if (overdue()) {
        <h2 id="pago" class="text-title font-bold">Pasó el plazo para pagar</h2>
        <p class="mt-2 max-w-prose">
          Si ya pagaste, envíanos el comprobante. Si todavía quieres el pedido, escríbenos antes de
          pagar: los precios y las existencias pueden haber cambiado.
        </p>
        @if (question(); as link) {
          <a [href]="link" target="_blank" rel="noopener" class="btn btn-primary mt-5"
            >Escribir por WhatsApp</a
          >
        }
      } @else {
        <h2 id="pago" class="text-title font-bold">Paga {{ bs(order().total!) }} con el QR</h2>
        <div class="mt-5 grid gap-6 sm:grid-cols-[auto_1fr] sm:gap-8">
          <div class="w-full max-w-64">
            @if (image(); as image) {
              <img
                [src]="image"
                alt="Código QR para pagar"
                class="aspect-square w-full rounded-brand bg-white object-contain p-3"
                data-testid="qr"
              />
              <a [href]="image" [download]="fileName()" class="btn btn-secondary mt-3 w-full"
                >Descargar QR</a
              >
            } @else if (loading.problem(); as problem) {
              <div role="alert">
                <p>{{ problem.detail }}</p>
                <button type="button" class="btn btn-secondary mt-3" (click)="load()">
                  Volver a cargar el QR
                </button>
              </div>
            } @else {
              <p role="status" class="text-ink-muted">Cargando el QR…</p>
            }
          </div>
          <div>
            <ol class="list-decimal space-y-3 pl-5">
              <li>
                Escanea el QR con la aplicación de tu banco. Si estás en el celular, descárgalo y
                elígelo desde tus imágenes.
              </li>
              <li>
                Paga el monto exacto:
                <strong data-testid="amount">{{ bs(order().total!) }}</strong>.
                <button type="button" class="btn-link" (click)="copy()">Copiar monto</button>
                <span role="status" class="ml-2 text-success">{{ copied() }}</span>
              </li>
              <li>
                {{
                  receipt()
                    ? 'Envíanos el comprobante.'
                    : 'Envíanos el comprobante con la referencia ' + order().reference + '.'
                }}
              </li>
            </ol>
            @if (receipt(); as link) {
              <a [href]="link" target="_blank" rel="noopener" class="btn btn-primary mt-5"
                >Enviar comprobante por WhatsApp</a
              >
            }
            <p class="mt-4 max-w-prose text-sm">
              Puedes pagar hasta el {{ date(order().expiresAt!) }}. Revisamos cada pago en el banco;
              cuando lo veamos, este pedido pasará a «Pagado».
            </p>
          </div>
        </div>
      }
    </section>
  `,
})
export class OrderPayment {
  readonly order = input.required<OrderDetail>();
  readonly access = input.required<OrderAccess>();
  private readonly api = inject(OrderApi);
  private readonly site = inject(Site);
  protected readonly bs = formatBs;
  protected readonly date = formatDate;
  protected readonly overdue = computed(() => isOverdue(this.order()));
  protected readonly fileName = computed(() => `QR-${this.order().reference}.png`);
  protected readonly image = signal('');
  protected readonly loading = new Submission();
  protected readonly copied = signal('');
  protected readonly question = computed(() => this.whatsapp(questionMessage));
  protected readonly receipt = computed(() =>
    this.whatsapp((reference) => receiptMessage(reference, this.order().total!)),
  );
  /** La cotización aceptada: cada una puede llevar otro QR. */
  private readonly payable = computed(() =>
    this.overdue() ? undefined : this.order().quote?.revision,
  );

  constructor() {
    effect(() => {
      if (this.payable()) {
        // Sin registrar lo que lee la carga: si no, cada respuesta la volvería a pedir.
        untracked(() => void this.load());
      }
    });
    inject(DestroyRef).onDestroy(() => this.show(null));
  }

  protected async load(): Promise<void> {
    await this.loading.run(async () => this.show(await this.api.qr(this.access())));
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.order().total!);
      this.copied.set('Copiado.');
    } catch {
      this.copied.set('No se pudo copiar.');
    }
  }

  private show(file: Blob | null): void {
    const previous = this.image();
    if (previous) {
      URL.revokeObjectURL(previous);
    }
    this.image.set(file ? URL.createObjectURL(file) : '');
  }

  private whatsapp(message: (reference: string) => string): string | null {
    const number = this.site.settings().whatsapp;
    return number && whatsappUrl(number, message(this.order().reference));
  }
}
