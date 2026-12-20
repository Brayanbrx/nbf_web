import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Submission, TextField, formatAmount, formatBs } from 'shared';
import { formatRate } from '../../core/catalog-forms';
import {
  CURRENCY_SYMBOL,
  PRICE_ERROR,
  PRICE_VALIDATORS,
  previewInBs,
  toApiPrice,
} from '../../core/price';
import { Product, ProductApi } from '../../core/product-api';
import { Session } from '../../core/session';
import { ProblemAlert } from '../../layout/problem-alert';
import { ProductStore } from './product-store';

/** El precio tiene su propio permiso, así que se guarda aparte de los demás datos. */
@Component({
  selector: 'spa-product-price',
  imports: [ReactiveFormsModule, ProblemAlert, TextField],
  host: { class: 'block' },
  template: `
    @if (store.product(); as product) {
      <section class="card" aria-labelledby="precio">
        <h2 id="precio" class="font-semibold">Precio</h2>
        <p class="mt-2 text-2xl font-semibold" data-testid="price">
          {{ product.price ? bs(product.price) : 'Sin precio' }}
        </p>
        @if (product.brand.priceCurrency !== 'BOB') {
          <p class="text-sm text-ink-muted">
            @if (product.basePrice) {
              {{ symbol() }} {{ amount(product.basePrice) }} con el tipo de cambio de la marca:
            }
            1 {{ symbol() }} = Bs {{ rate(product.brand.exchangeRate) }}
          </p>
        }
        @if (canEdit) {
          <form
            [formGroup]="form"
            (ngSubmit)="save($event, product)"
            novalidate
            class="mt-4 max-w-sm space-y-4"
          >
            <sps-text-field
              [label]="'Precio público nuevo en ' + symbol()"
              [hint]="hint()"
              [patternError]="priceError"
              [control]="form.controls.basePrice"
            />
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
export class ProductPrice {
  protected readonly store = inject(ProductStore);
  protected readonly canEdit = inject(Session).has('products.price.update');
  protected readonly priceError = PRICE_ERROR;
  protected readonly bs = formatBs;
  protected readonly amount = formatAmount;
  protected readonly rate = formatRate;
  protected readonly saving = new Submission();
  protected readonly form = inject(NonNullableFormBuilder).group({
    basePrice: ['', PRICE_VALIDATORS],
  });
  private readonly text = toSignal(this.form.controls.basePrice.valueChanges);
  protected readonly symbol = computed(
    () => CURRENCY_SYMBOL[this.store.product()?.brand.priceCurrency ?? 'BOB'],
  );
  protected readonly hint = computed(() => {
    const brand = this.store.product()?.brand;
    const bs = brand?.priceCurrency === 'USD' && previewInBs(this.text() ?? '', brand.exchangeRate);
    return bs ? `En la tienda: ${bs}.` : 'Los pedidos ya registrados no cambian.';
  });
  private readonly api = inject(ProductApi);

  protected async save(event: Event, product: Product): Promise<void> {
    this.store.notice.set('');
    const done = await this.saving.submit(event, this.form, async () => {
      const price = toApiPrice(this.form.controls.basePrice.value);
      this.store.saved(await this.api.changePrice(product, price), 'Precio guardado.');
    });
    if (done) {
      this.form.reset();
    }
  }

  protected reload(): void {
    this.saving.clear();
    this.store.reload();
  }
}
