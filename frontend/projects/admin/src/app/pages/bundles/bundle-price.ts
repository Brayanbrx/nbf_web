import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Submission, TextField, formatBs } from 'shared';
import { Bundle, BundleApi, PricingMode } from '../../core/bundle-api';
import { PRICE_ERROR, PRICE_VALIDATORS, toApiPrice, toCents } from '../../core/price';
import { Session } from '../../core/session';
import { ProblemAlert } from '../../layout/problem-alert';
import { BundleStore } from './bundle-store';

/** El precio tiene su propio permiso, así que se guarda aparte de los demás datos. */
@Component({
  selector: 'spa-bundle-price',
  imports: [ProblemAlert, ReactiveFormsModule, TextField],
  host: { class: 'block' },
  template: `
    @if (store.bundle(); as bundle) {
      <section class="card" aria-labelledby="precio">
        <h2 id="precio" class="font-semibold">Precio</h2>
        <p class="mt-2 text-2xl font-semibold" data-testid="price">
          {{ bundle.price ? bs(bundle.price) : 'Sin precio' }}
        </p>
        @if (bundle.pricingMode === 'FIXED_PRICE' && bundle.separatePrice) {
          <p class="text-sm text-ink-muted">
            Por separado, sus productos cuestan {{ bs(bundle.separatePrice) }}.
          </p>
          @if (moreExpensive()) {
            <p class="alert alert-info mt-3">
              El combo cuesta más que comprar sus productos por separado.
            </p>
          }
        }
        @if (canEdit) {
          <form
            [formGroup]="form"
            (ngSubmit)="save($event, bundle)"
            novalidate
            class="mt-4 max-w-md space-y-4"
          >
            <fieldset>
              <legend class="field-label">¿Cómo se cobra?</legend>
              <label class="flex min-h-11 items-center gap-3">
                <input
                  type="radio"
                  value="SUM_OF_ITEMS"
                  class="size-5 shrink-0 accent-primary"
                  [formControl]="form.controls.pricingMode"
                />
                La suma de sus productos
              </label>
              <label class="flex min-h-11 items-center gap-3">
                <input
                  type="radio"
                  value="FIXED_PRICE"
                  class="size-5 shrink-0 accent-primary"
                  [formControl]="form.controls.pricingMode"
                />
                Un precio fijo en bolivianos
              </label>
              <p class="field-hint">
                {{
                  fixed()
                    ? 'No cambia aunque cambien el tipo de cambio o los precios de sus productos.'
                    : 'Cambia solo, con el precio de cada producto y el tipo de cambio de su marca.'
                }}
              </p>
            </fieldset>
            @if (fixed()) {
              <sps-text-field
                label="Precio del combo en Bs"
                hint="Los pedidos ya registrados no cambian."
                [patternError]="priceError"
                [control]="form.controls.fixedPrice"
              />
            }
            <spa-problem-alert
              class="block empty:hidden"
              [problem]="saving.problem()"
              (reload)="reload()"
            />
            <button class="btn btn-secondary" [disabled]="saving.pending()">Guardar precio</button>
          </form>
        }
      </section>
    }
  `,
})
export class BundlePrice {
  protected readonly store = inject(BundleStore);
  protected readonly canEdit = inject(Session).has('bundles.price.update');
  protected readonly priceError = PRICE_ERROR;
  protected readonly bs = formatBs;
  protected readonly saving = new Submission();
  protected readonly form = inject(NonNullableFormBuilder).group({
    pricingMode: 'SUM_OF_ITEMS' as PricingMode,
    fixedPrice: ['', PRICE_VALIDATORS],
  });
  private readonly mode = toSignal(this.form.controls.pricingMode.valueChanges, {
    initialValue: this.form.controls.pricingMode.value,
  });
  protected readonly fixed = computed(() => this.mode() === 'FIXED_PRICE');
  protected readonly moreExpensive = computed(() => {
    const { price, separatePrice } = this.store.bundle() ?? {};
    return !!price && !!separatePrice && toCents(price) > toCents(separatePrice);
  });
  private readonly api = inject(BundleApi);

  constructor() {
    effect(() => {
      const { fixedPrice } = this.form.controls;
      if (this.fixed()) {
        fixedPrice.enable();
      } else {
        fixedPrice.disable();
      }
    });
    effect(() => {
      const bundle = this.store.bundle();
      if (bundle && !this.form.dirty) {
        this.form.setValue({
          pricingMode: bundle.pricingMode,
          fixedPrice: bundle.fixedPrice?.replace('.', ',') ?? '',
        });
      }
    });
  }

  protected async save(event: Event, bundle: Bundle): Promise<void> {
    this.store.notice.set('');
    await this.saving.submit(event, this.form, async () => {
      const { pricingMode, fixedPrice } = this.form.getRawValue();
      const saved = await this.api.changePrice(
        bundle,
        pricingMode,
        pricingMode === 'FIXED_PRICE' ? toApiPrice(fixedPrice) : null,
      );
      this.form.markAsPristine();
      this.store.saved(saved, 'Precio guardado.');
    });
  }

  protected reload(): void {
    this.saving.clear();
    this.form.markAsPristine();
    this.store.reload();
  }
}
