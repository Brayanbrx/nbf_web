import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Submission, TextArea, TextField, formatBs, requiredText } from 'shared';
import { Order, OrderApi, OrderItem, RequestedItem } from '../../core/order-api';
import { AMOUNT_ERROR, AMOUNT_VALIDATORS, fromCents, toApiPrice, toCents } from '../../core/price';
import { ProblemAlert } from '../../layout/problem-alert';

const QUANTITY = /^\s*\d{1,3}\s*$/;

/** Cotización final: qué se puede entregar, a qué precio y con cuánto de envío. */
@Component({
  selector: 'spa-order-quote-form',
  imports: [ReactiveFormsModule, RouterLink, ProblemAlert, TextArea, TextField],
  host: { class: 'block' },
  template: `
    @if (!data().qrReady) {
      <p class="alert alert-error" role="alert">
        Primero carga el QR de cobro: sin él, el cliente no podría pagar.
        <a routerLink="/ajustes/pedidos" class="link">Ir a los ajustes de pedidos</a>
      </p>
    }
    <form [formGroup]="form" (ngSubmit)="save($event)" novalidate class="space-y-5">
      <fieldset>
        <legend class="font-semibold">¿Cuánto puedes entregar?</legend>
        <p class="field-hint">Pon 0 en lo que no esté disponible. El cliente verá cada cambio.</p>
        <ul class="mt-2 divide-y divide-ink/10">
          @for (item of data().requested; track item.productId ?? item.bundleId; let i = $index) {
            <li class="flex items-center justify-between gap-4 py-3">
              <label [for]="'cantidad-' + i" class="min-w-0 break-words">
                {{ item.name }}
                <span class="block text-sm text-ink-muted"
                  >Pidió {{ item.quantity }}, a {{ bs(price(item)) }} c/u</span
                >
              </label>
              <input
                [id]="'cantidad-' + i"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                class="input w-20! shrink-0 text-center"
                [formControl]="form.controls.quantities.at(i)"
                [attr.aria-invalid]="form.controls.quantities.at(i).invalid ? 'true' : null"
              />
            </li>
          }
        </ul>
        @if (badQuantities()) {
          <p class="field-error">Escribe cantidades enteras, de 0 a 999.</p>
        }
      </fieldset>
      @if (priceChanged()) {
        <label class="flex min-h-11 items-start gap-3">
          <input
            type="checkbox"
            class="mt-0.5 size-5 shrink-0 accent-primary"
            [formControl]="form.controls.currentPrices"
          />
          <span
            >Cobrar los precios de hoy.
            <span class="text-ink-muted"
              >Cambiaron desde que pidió. Sin marcar, se respetan los de su pedido.</span
            ></span
          >
        </label>
      }
      <sps-text-field
        class="max-w-xs"
        label="Costo del envío en Bs"
        hint="Escribe 0 si no se cobra."
        [patternError]="amountError"
        [control]="form.controls.shippingAmount"
      />
      <sps-text-area
        label="Mensaje para el cliente"
        [optional]="true"
        [rows]="3"
        [control]="form.controls.message"
      />
      @if (accepted()) {
        <sps-text-area
          label="Motivo del cambio"
          hint="El cliente ya aceptó otro total y tendrá que aceptar este. El motivo queda en el historial."
          [rows]="2"
          [control]="form.controls.reason"
        />
      }
      <p class="text-lg">
        Total: <strong data-testid="quote-total">{{ total() ?? '—' }}</strong>
      </p>
      <spa-problem-alert
        class="block empty:hidden"
        [problem]="saving.problem()"
        (reload)="reload.emit()"
      />
      <div class="flex flex-wrap gap-2">
        <button class="btn btn-primary" [disabled]="saving.pending() || !data().qrReady">
          Enviar cotización
        </button>
        <button type="button" class="btn btn-secondary" (click)="cancelled.emit()">Volver</button>
      </div>
    </form>
  `,
})
export class OrderQuoteForm implements OnInit {
  readonly data = input.required<Order>();
  readonly saved = output<Order>();
  readonly cancelled = output<void>();
  readonly reload = output<void>();
  private readonly api = inject(OrderApi);
  protected readonly bs = formatBs;
  protected readonly amountError = AMOUNT_ERROR;
  protected readonly saving = new Submission();
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly form = this.fb.group({
    quantities: this.fb.array<string>([]),
    currentPrices: [false],
    shippingAmount: ['', AMOUNT_VALIDATORS],
    message: ['', Validators.maxLength(500)],
    reason: ['', Validators.maxLength(300)],
  });
  /** Los formularios no son signals: cada cambio de valor vuelve a calcular el total. */
  private readonly changes = signal(0);
  protected readonly accepted = computed(() => this.data().order.status === 'CONFIRMED');
  protected readonly priceChanged = computed(() =>
    this.data().requested.some(
      ({ currentPrice, unitPrice }) => currentPrice && currentPrice !== unitPrice,
    ),
  );
  protected readonly badQuantities = computed(() => {
    this.changes();
    return this.form.controls.quantities.invalid;
  });
  protected readonly total = computed(() => {
    this.changes();
    const { shippingAmount } = this.form.controls;
    if (shippingAmount.invalid || this.badQuantities()) {
      return null;
    }
    const cents = this.data().requested.reduce(
      (sum, item, i) =>
        sum + toCents(this.price(item)) * BigInt(this.form.controls.quantities.at(i).value.trim()),
      toCents(toApiPrice(shippingAmount.value)),
    );
    return formatBs(fromCents(cents));
  });

  /** Parte de la cotización vigente; si no hay, de lo que pidió. */
  ngOnInit(): void {
    const { requested, quotes } = this.data();
    const current = quotes.find(({ replacedAt }) => !replacedAt);
    for (const { sku, brandName, quantity } of requested) {
      // Dos marcas pueden usar el mismo código.
      const same = (item: OrderItem) => item.sku === sku && item.brandName === brandName;
      const quoted = current?.items.find(same)?.quantity ?? 0;
      this.form.controls.quantities.push(
        this.fb.control(String(current ? quoted : quantity), [
          Validators.required,
          Validators.pattern(QUANTITY),
        ]),
      );
    }
    this.form.patchValue({
      shippingAmount: current?.shippingAmount.replace('.', ',') ?? '',
      message: current?.message ?? '',
    });
    if (this.accepted()) {
      this.form.controls.reason.addValidators(requiredText);
      this.form.controls.reason.updateValueAndValidity();
    }
    this.form.valueChanges.subscribe(() => this.changes.update((n) => n + 1));
  }

  protected price({ unitPrice, currentPrice }: RequestedItem): string {
    return (this.form.controls.currentPrices.value && currentPrice) || unitPrice;
  }

  protected async save(event: Event): Promise<void> {
    await this.saving.submit(event, this.form, async () => {
      const { quantities, currentPrices, shippingAmount, message, reason } =
        this.form.getRawValue();
      this.saved.emit(
        await this.api.quote(this.data(), {
          lines: this.data().requested.map(({ productId, bundleId }, i) => ({
            ...(bundleId ? { bundleId } : { productId: productId! }),
            quantity: Number(quantities[i]),
          })),
          currentPrices,
          shippingAmount: toApiPrice(shippingAmount),
          message: message.trim(),
          reason: reason.trim(),
        }),
      );
    });
  }
}
