import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Modal, Submission, TextField, formatBs } from 'shared';
import { ADMIN } from '../../core/api';
import { Brand, CatalogApi, RateChange, RatePreview } from '../../core/catalog-api';
import { RATE_ERROR, RATE_VALIDATORS, formatRate, toApiRate } from '../../core/catalog-forms';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { ProblemAlert } from '../../layout/problem-alert';
import { BrandStore } from './brand-store';

/** ADR-0007: vista previa, confirmación (doble si cambia más del 20 %) e historial. */
@Component({
  selector: 'spa-brand-rate-tab',
  imports: [DatePipe, ReactiveFormsModule, LoadState, Modal, ProblemAlert, TextField],
  template: `
    @if (store.brand(); as brand) {
      @if (brand.priceCurrency === 'USD') {
        <div class="max-w-3xl space-y-6">
          <section class="card" aria-labelledby="vigente">
            <h2 id="vigente" class="font-semibold">Tipo de cambio vigente</h2>
            <p class="mt-2 text-2xl font-semibold" data-testid="current-rate">
              1 US$ = Bs {{ format(brand.exchangeRate) }}
            </p>
            <p class="text-sm text-ink-muted">Desde el {{ brand.exchangeRateUpdatedAt | date }}</p>
            @if (session.has('brands.pricing.update')) {
              <form
                [formGroup]="form"
                (ngSubmit)="review($event, brand)"
                novalidate
                class="mt-6 space-y-4"
              >
                <sps-text-field
                  label="Nuevo tipo de cambio (Bs por 1 US$)"
                  [patternError]="rateError"
                  [control]="form.controls.exchangeRate"
                />
                <sps-text-field
                  label="Motivo"
                  hint="Queda en el historial."
                  [optional]="true"
                  [control]="form.controls.reason"
                />
                <spa-problem-alert
                  class="block empty:hidden"
                  [problem]="reviewing.problem()"
                  (reload)="reload()"
                />
                <button class="btn btn-primary" [disabled]="reviewing.pending()">
                  Revisar cambio
                </button>
              </form>
            }
          </section>

          <section aria-labelledby="historial">
            <h2 id="historial" class="mb-3 font-semibold">Historial</h2>
            <spa-load-state [resource]="history" />
            @if (history.hasValue()) {
              @if (history.value(); as changes) {
                @if (changes.length) {
                  <div class="overflow-x-auto rounded-brand bg-surface ring-1 ring-ink/10">
                    <table class="w-full text-left text-sm">
                      <caption class="sr-only">
                        Cambios del tipo de cambio
                      </caption>
                      <thead class="border-b border-ink/10 text-ink-muted">
                        <tr>
                          <th scope="col" class="px-4 py-3 font-medium">Fecha</th>
                          <th scope="col" class="px-4 py-3 font-medium">Cambio</th>
                          <th scope="col" class="px-4 py-3 font-medium">Productos</th>
                          <th scope="col" class="px-4 py-3 font-medium">Quién</th>
                          <th scope="col" class="px-4 py-3 font-medium">Motivo</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-ink/10">
                        @for (change of changes; track change.createdAt) {
                          <tr>
                            <td class="px-4 py-3 whitespace-nowrap">
                              {{ change.createdAt | date }}
                            </td>
                            <td class="px-4 py-3 whitespace-nowrap">
                              {{ format(change.oldRate) }} → {{ format(change.newRate) }}
                            </td>
                            <td class="px-4 py-3">{{ change.productsAffected }}</td>
                            <td class="px-4 py-3">{{ change.changedBy }}</td>
                            <td class="px-4 py-3">{{ change.reason ?? '—' }}</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                } @else {
                  <p class="card">Todavía no hubo cambios.</p>
                }
              }
            }
          </section>
        </div>

        @if (preview(); as change) {
          <sps-modal heading="Confirmar tipo de cambio" (dismissed)="preview.set(null)">
            <p>
              1 US$ pasa de <strong>Bs {{ format(change.currentRate) }}</strong> a
              <strong>Bs {{ format(change.newRate) }}</strong> (una variación de
              {{ change.variationPercent.replace('.', ',') }} %).
            </p>
            @if (change.products.length) {
              <div class="max-h-64 overflow-auto rounded-brand ring-1 ring-ink/15" tabindex="0">
                <table class="w-full text-left text-sm">
                  <caption class="px-3 py-2 text-left font-medium">
                    {{
                      change.products.length === 1
                        ? 'Cambia el precio de 1 producto'
                        : 'Cambian los precios de ' + change.products.length + ' productos'
                    }}
                  </caption>
                  <thead class="border-y border-ink/10 text-ink-muted">
                    <tr>
                      <th scope="col" class="px-3 py-2 font-medium">Producto</th>
                      <th scope="col" class="px-3 py-2 font-medium">Ahora</th>
                      <th scope="col" class="px-3 py-2 font-medium">Después</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-ink/10">
                    @for (product of change.products; track product.productId) {
                      <tr>
                        <th scope="row" class="px-3 py-2 font-normal break-words">
                          {{ product.name }}
                        </th>
                        <td class="px-3 py-2 whitespace-nowrap">{{ bs(product.currentPrice) }}</td>
                        <td class="px-3 py-2 whitespace-nowrap">{{ bs(product.newPrice) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <p>Esta marca todavía no tiene productos con precio.</p>
            }
            @if (change.pendingOrders.length) {
              <div class="text-sm">
                <p>
                  {{
                    change.pendingOrders.length === 1
                      ? 'Un pedido sin confirmar conserva su precio anterior:'
                      : change.pendingOrders.length +
                        ' pedidos sin confirmar conservan su precio anterior:'
                  }}
                </p>
                <ul class="mt-1 flex max-h-24 flex-wrap gap-x-4 overflow-auto" tabindex="0">
                  @for (order of change.pendingOrders; track order.reference) {
                    <li class="font-medium">{{ order.reference }}</li>
                  }
                </ul>
              </div>
            } @else {
              <p class="text-sm text-ink-muted">
                Los pedidos ya registrados conservan el precio con el que se hicieron.
              </p>
            }
            @if (change.requiresConfirmation) {
              <label class="alert flex items-start gap-2 border-warning/50 bg-warning/5">
                <input
                  #large
                  type="checkbox"
                  class="mt-0.5 size-5 shrink-0 accent-primary"
                  (change)="confirmed.set(large.checked)"
                />
                Es un cambio de más del 20 %. Comprobé que el número es correcto.
              </label>
            }
            <spa-problem-alert class="block empty:hidden" [problem]="saving.problem()" />
            <div class="flex flex-wrap justify-end gap-2">
              <button type="button" class="btn btn-secondary" (click)="preview.set(null)">
                Cancelar
              </button>
              <button
                type="button"
                class="btn btn-primary"
                [disabled]="saving.pending() || (change.requiresConfirmation && !confirmed())"
                (click)="apply(brand, change)"
              >
                Aplicar cambio
              </button>
            </div>
          </sps-modal>
        }
      } @else {
        <p class="card max-w-xl">
          Los precios de esta marca están en bolivianos: no usa tipo de cambio.
        </p>
      }
    }
  `,
})
export class BrandRateTab {
  protected readonly store = inject(BrandStore);
  protected readonly session = inject(Session);
  protected readonly format = formatRate;
  protected readonly bs = formatBs;
  protected readonly rateError = RATE_ERROR;
  protected readonly form = inject(NonNullableFormBuilder).group({
    exchangeRate: ['', RATE_VALIDATORS],
    reason: ['', Validators.maxLength(200)],
  });
  protected readonly reviewing = new Submission();
  protected readonly saving = new Submission();
  protected readonly preview = signal<RatePreview | null>(null);
  protected readonly confirmed = signal(false);
  private readonly usesRate = computed(() => {
    const brand = this.store.brand();
    return brand?.priceCurrency === 'USD' ? brand.id : undefined;
  });
  protected readonly history = httpResource<RateChange[]>(() => {
    const id = this.usesRate();
    return id && `${ADMIN}/brands/${id}/exchange-rate/history`;
  });
  private readonly api = inject(CatalogApi);

  protected async review(event: Event, brand: Brand): Promise<void> {
    this.store.notice.set('');
    this.saving.clear();
    this.confirmed.set(false);
    await this.reviewing.submit(event, this.form, async () => {
      const rate = toApiRate(this.form.controls.exchangeRate.value);
      this.preview.set(await this.api.previewRate(brand, rate));
    });
  }

  protected async apply(brand: Brand, change: RatePreview): Promise<void> {
    const done = await this.saving.run(async () => {
      const saved = await this.api.changeRate(brand, {
        exchangeRate: change.newRate,
        reason: this.form.controls.reason.value,
        confirmLargeChange: this.confirmed(),
      });
      this.store.saved(saved, 'Tipo de cambio actualizado.');
    });
    if (done) {
      this.preview.set(null);
      this.form.reset();
      this.history.reload();
    }
  }

  protected reload(): void {
    this.reviewing.clear();
    this.store.reload();
  }
}
