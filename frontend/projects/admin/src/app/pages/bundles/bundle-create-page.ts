import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Submission, TextField, requiredText } from 'shared';
import { BundleApi } from '../../core/bundle-api';
import {
  SKU_ERROR,
  SKU_VALIDATORS,
  SLUG_ERROR,
  SLUG_VALIDATORS,
  suggestSlug,
} from '../../core/catalog-forms';
import { ProblemAlert } from '../../layout/problem-alert';

@Component({
  selector: 'spa-bundle-create-page',
  imports: [ReactiveFormsModule, RouterLink, ProblemAlert, TextField],
  template: `
    <a routerLink="/combos" class="btn-link">← Combos</a>
    <h1 class="text-2xl font-semibold">Nuevo combo</h1>
    <p class="mt-1 max-w-xl text-ink-muted">
      Se crea como borrador: después eliges sus productos, el precio y las fotos, y lo publicas.
    </p>
    <form
      [formGroup]="form"
      (ngSubmit)="submit($event)"
      novalidate
      class="card mt-6 max-w-xl space-y-4"
    >
      <sps-text-field label="Nombre" [control]="form.controls.name" />
      <sps-text-field
        label="Código (SKU)"
        hint="Uno tuyo, para reconocerlo en los pedidos."
        [patternError]="skuError"
        [control]="form.controls.sku"
      />
      <sps-text-field
        label="Dirección en la tienda"
        [hint]="'/combos/' + (slug() || '…')"
        [patternError]="slugError"
        [control]="form.controls.slug"
      />
      <spa-problem-alert class="block empty:hidden" [problem]="submission.problem()" />
      <button class="btn btn-primary" [disabled]="submission.pending()">
        {{ submission.pending() ? 'Creando…' : 'Crear combo' }}
      </button>
    </form>
  `,
})
export class BundleCreatePage {
  protected readonly slugError = SLUG_ERROR;
  protected readonly skuError = SKU_ERROR;
  protected readonly submission = new Submission();
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [requiredText, Validators.maxLength(120)]],
    sku: ['', SKU_VALIDATORS],
    slug: ['', SLUG_VALIDATORS],
  });
  protected readonly slug = toSignal(this.form.controls.slug.valueChanges);
  private readonly api = inject(BundleApi);
  private readonly router = inject(Router);

  constructor() {
    suggestSlug(this.form.controls.name, this.form.controls.slug);
  }

  protected async submit(event: Event): Promise<void> {
    await this.submission.submit(event, this.form, async () => {
      const bundle = await this.api.create(this.form.getRawValue());
      await this.router.navigate(['/combos', bundle.id]);
    });
  }
}
