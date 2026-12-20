import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Submission, TextArea, TextField, requiredText } from 'shared';
import { Brand, CatalogApi, MediaAsset } from '../../core/catalog-api';
import { SLUG_ERROR, SLUG_VALIDATORS } from '../../core/catalog-forms';
import { EditsData } from '../../core/pending-changes';
import { Session } from '../../core/session';
import { ImageField } from '../../layout/image-field';
import { ProblemAlert } from '../../layout/problem-alert';
import { BrandStore } from './brand-store';

@Component({
  selector: 'spa-brand-data-tab',
  imports: [ReactiveFormsModule, ImageField, ProblemAlert, TextArea, TextField],
  template: `
    @if (store.brand(); as brand) {
      <form [formGroup]="form" (ngSubmit)="save($event, brand)" novalidate class="card max-w-2xl">
        <fieldset class="min-w-0 space-y-4" [disabled]="!canEdit">
          <legend class="sr-only">Datos de la marca</legend>
          <sps-text-field label="Nombre" [control]="form.controls.name" />
          <sps-text-field
            label="Dirección en la tienda"
            [hint]="slugHint()"
            [patternError]="slugError"
            [control]="form.controls.slug"
          />
          <sps-text-field
            label="Frase corta"
            hint="Acompaña al nombre en la lista de marcas."
            [optional]="true"
            [control]="form.controls.tagline"
          />
          <sps-text-area
            label="Descripción"
            hint="Hace falta para publicar. Usa solo textos autorizados por la marca."
            [rows]="6"
            [control]="form.controls.description"
          />
          <spa-image-field label="Logo" purpose="LOGO" [control]="form.controls.logoId" />
        </fieldset>
        <spa-problem-alert
          class="mt-4 block empty:hidden"
          [problem]="saving.problem()"
          (reload)="reload()"
        />
        @if (canEdit) {
          <button class="btn btn-primary mt-6" [disabled]="saving.pending()">Guardar datos</button>
        }
      </form>
    }
  `,
})
export class BrandDataTab implements EditsData {
  protected readonly store = inject(BrandStore);
  protected readonly canEdit = inject(Session).has('brands.update');
  protected readonly slugError = SLUG_ERROR;
  protected readonly saving = new Submission();
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [requiredText, Validators.maxLength(80)]],
    slug: ['', SLUG_VALIDATORS],
    tagline: ['', Validators.maxLength(160)],
    description: ['', Validators.maxLength(2000)],
    logoId: new FormControl<MediaAsset | null>(null),
  });
  private readonly slug = toSignal(this.form.controls.slug.valueChanges);
  protected readonly slugHint = computed(() => {
    const brand = this.store.brand();
    return brand?.wasPublished && this.slug() !== brand.slug
      ? 'La dirección anterior llevará a la nueva.'
      : `/marcas/${this.slug() ?? ''}`;
  });
  private readonly api = inject(CatalogApi);

  constructor() {
    effect(() => {
      const brand = this.store.brand();
      // Publicar o recargar no debe borrar lo que se está escribiendo.
      if (brand && !this.form.dirty) {
        this.form.reset({
          name: brand.name,
          slug: brand.slug,
          tagline: brand.tagline ?? '',
          description: brand.description ?? '',
          logoId: brand.logo,
        });
      }
    });
  }

  hasChanges(): boolean {
    return this.form.dirty;
  }

  protected async save(event: Event, brand: Brand): Promise<void> {
    this.store.notice.set('');
    await this.saving.submit(event, this.form, async () => {
      const { logoId: logo, ...data } = this.form.getRawValue();
      const saved = await this.api.updateBrand(brand, { ...data, logoId: logo?.id ?? null });
      this.form.markAsPristine();
      this.store.saved(saved, 'Datos guardados.');
    });
  }

  protected reload(): void {
    this.saving.clear();
    this.form.markAsPristine();
    this.store.reload();
  }
}
