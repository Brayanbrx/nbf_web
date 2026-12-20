import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SelectField, Submission, TextField, requiredText } from 'shared';
import { CatalogApi } from '../../core/catalog-api';
import {
  RATE_ERROR,
  RATE_VALIDATORS,
  SLUG_ERROR,
  SLUG_VALIDATORS,
  suggestSlug,
  toApiRate,
} from '../../core/catalog-forms';
import { Session } from '../../core/session';
import { ProblemAlert } from '../../layout/problem-alert';

const CURRENCIES = [
  { value: 'BOB', label: 'Bolivianos (Bs)' },
  { value: 'USD', label: 'Dólares (US$)' },
];

@Component({
  selector: 'spa-brand-create-page',
  imports: [ReactiveFormsModule, RouterLink, SelectField, TextField, ProblemAlert],
  template: `
    <a routerLink="/marcas" class="btn-link">← Marcas</a>
    <h1 class="text-2xl font-semibold">Nueva marca</h1>
    <p class="mt-1 max-w-xl text-ink-muted">
      Se crea como borrador: nadie la ve en la tienda hasta que la publiques.
    </p>
    <form
      [formGroup]="form"
      (ngSubmit)="submit($event)"
      novalidate
      class="card mt-6 max-w-xl space-y-4"
    >
      <sps-text-field label="Nombre" [control]="form.controls.name" />
      <sps-text-field
        label="Dirección en la tienda"
        [hint]="'/marcas/' + (slug() || '…')"
        [patternError]="slugError"
        [control]="form.controls.slug"
      />
      <sps-select-field
        label="Moneda de sus precios"
        [hint]="currencyHint"
        [options]="currencies"
        [control]="form.controls.priceCurrency"
      />
      @if (currency() === 'USD') {
        <sps-text-field
          label="Tipo de cambio (Bs por 1 US$)"
          hint="Por ejemplo, 9,80. Podrás cambiarlo cuando haga falta."
          [patternError]="rateError"
          [control]="form.controls.exchangeRate"
        />
      }
      <spa-problem-alert class="block empty:hidden" [problem]="submission.problem()" />
      <button class="btn btn-primary" [disabled]="submission.pending()">
        {{ submission.pending() ? 'Creando…' : 'Crear marca' }}
      </button>
    </form>
  `,
})
export class BrandCreatePage {
  private readonly canSetRate = inject(Session).has('brands.pricing.update');
  protected readonly currencies = this.canSetRate ? CURRENCIES : CURRENCIES.slice(0, 1);
  protected readonly currencyHint = this.canSetRate
    ? 'No se puede cambiar después. La tienda muestra siempre los precios en bolivianos.'
    : 'Para crear una marca en dólares necesitas el permiso de tipo de cambio.';
  protected readonly slugError = SLUG_ERROR;
  protected readonly rateError = RATE_ERROR;
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [requiredText, Validators.maxLength(80)]],
    slug: ['', SLUG_VALIDATORS],
    priceCurrency: ['', Validators.required],
    exchangeRate: [{ value: '', disabled: true }, RATE_VALIDATORS],
  });
  protected readonly slug = toSignal(this.form.controls.slug.valueChanges);
  protected readonly currency = toSignal(this.form.controls.priceCurrency.valueChanges);
  protected readonly submission = new Submission();
  private readonly api = inject(CatalogApi);
  private readonly router = inject(Router);

  constructor() {
    const { name, slug, priceCurrency, exchangeRate } = this.form.controls;
    suggestSlug(name, slug);
    priceCurrency.valueChanges.subscribe((currency) =>
      currency === 'USD' ? exchangeRate.enable() : exchangeRate.disable(),
    );
  }

  protected async submit(event: Event): Promise<void> {
    await this.submission.submit(event, this.form, async () => {
      const { name, slug, priceCurrency, exchangeRate } = this.form.getRawValue();
      const brand = await this.api.createBrand({
        name,
        slug,
        priceCurrency,
        exchangeRate: priceCurrency === 'USD' ? toApiRate(exchangeRate) : null,
      });
      await this.router.navigate(['/marcas', brand.id]);
    });
  }
}
