import { httpResource } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SelectField, Submission, TextField, requiredText } from 'shared';
import { ADMIN } from '../../core/api';
import {
  SKU_ERROR,
  SKU_VALIDATORS,
  SLUG_ERROR,
  SLUG_VALIDATORS,
  suggestSlug,
} from '../../core/catalog-forms';
import {
  CURRENCY_SYMBOL,
  PRICE_ERROR,
  PRICE_PATTERN,
  previewInBs,
  toApiPrice,
} from '../../core/price';
import { ProductApi, ProductOptions } from '../../core/product-api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { ProblemAlert } from '../../layout/problem-alert';

@Component({
  selector: 'spa-product-create-page',
  imports: [ReactiveFormsModule, RouterLink, LoadState, ProblemAlert, SelectField, TextField],
  template: `
    <a routerLink="/productos" class="btn-link">← Productos</a>
    <h1 class="text-2xl font-semibold">Nuevo producto</h1>
    <p class="mt-1 max-w-xl text-ink-muted">
      Se crea como borrador: después añades fotos, categoría y textos, y lo publicas.
    </p>
    <spa-load-state [resource]="options" />
    @if (options.hasValue()) {
      @if (brandOptions().length) {
        <form
          [formGroup]="form"
          (ngSubmit)="submit($event)"
          novalidate
          class="card mt-6 max-w-xl space-y-4"
        >
          <sps-select-field
            label="Marca"
            hint="No se puede cambiar después."
            [options]="brandOptions()"
            [control]="form.controls.brandId"
          />
          <sps-text-field label="Nombre" [control]="form.controls.name" />
          <sps-text-field
            label="Código (SKU)"
            hint="El de la marca, si lo tiene. No se repite dentro de la marca."
            [patternError]="skuError"
            [control]="form.controls.sku"
          />
          <sps-text-field
            label="Dirección en la tienda"
            [hint]="'/productos/' + (slug() || '…')"
            [patternError]="slugError"
            [control]="form.controls.slug"
          />
          @if (canPrice) {
            <sps-text-field
              [label]="'Precio público en ' + symbol()"
              [hint]="priceHint()"
              [optional]="true"
              [patternError]="priceError"
              [control]="form.controls.basePrice"
            />
          }
          <spa-problem-alert class="block empty:hidden" [problem]="submission.problem()" />
          <button class="btn btn-primary" [disabled]="submission.pending()">
            {{ submission.pending() ? 'Creando…' : 'Crear producto' }}
          </button>
        </form>
      } @else {
        <p class="card mt-6 max-w-xl">Primero crea una marca: cada producto pertenece a una.</p>
      }
    }
  `,
})
export class ProductCreatePage {
  protected readonly canPrice = inject(Session).has('products.price.update');
  protected readonly slugError = SLUG_ERROR;
  protected readonly skuError = SKU_ERROR;
  protected readonly priceError = PRICE_ERROR;
  protected readonly options = httpResource<ProductOptions>(() => `${ADMIN}/products/options`);
  protected readonly form = inject(NonNullableFormBuilder).group({
    brandId: ['', Validators.required],
    name: ['', [requiredText, Validators.maxLength(120)]],
    sku: ['', SKU_VALIDATORS],
    slug: ['', SLUG_VALIDATORS],
    basePrice: ['', PRICE_PATTERN],
  });
  protected readonly submission = new Submission();
  protected readonly slug = toSignal(this.form.controls.slug.valueChanges);
  private readonly brandId = toSignal(this.form.controls.brandId.valueChanges);
  private readonly price = toSignal(this.form.controls.basePrice.valueChanges);
  private readonly available = computed(() =>
    this.options.hasValue()
      ? this.options.value()!.brands.filter((brand) => brand.status !== 'ARCHIVED')
      : [],
  );
  protected readonly brandOptions = computed(() =>
    this.available().map((brand) => ({ value: brand.id, label: brand.name })),
  );
  private readonly brand = computed(() =>
    this.available().find((brand) => brand.id === this.brandId()),
  );
  protected readonly symbol = computed(() => CURRENCY_SYMBOL[this.brand()?.priceCurrency ?? 'BOB']);
  protected readonly priceHint = computed(() => {
    const brand = this.brand();
    const bs =
      brand?.priceCurrency === 'USD' && previewInBs(this.price() ?? '', brand.exchangeRate);
    return bs ? `En la tienda: ${bs}.` : 'Puedes ponerlo después. Hace falta para publicar.';
  });
  private readonly api = inject(ProductApi);
  private readonly router = inject(Router);

  constructor() {
    suggestSlug(this.form.controls.name, this.form.controls.slug);
  }

  protected async submit(event: Event): Promise<void> {
    await this.submission.submit(event, this.form, async () => {
      const { basePrice, ...data } = this.form.getRawValue();
      const product = await this.api.create({
        ...data,
        basePrice: basePrice.trim() ? toApiPrice(basePrice) : null,
      });
      await this.router.navigate(['/productos', product.id]);
    });
  }
}
