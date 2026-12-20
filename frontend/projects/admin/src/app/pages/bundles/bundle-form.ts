import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Submission, TextArea, TextField, requiredText } from 'shared';
import { Bundle, BundleApi } from '../../core/bundle-api';
import { SKU_ERROR, SKU_VALIDATORS, SLUG_ERROR, SLUG_VALIDATORS } from '../../core/catalog-forms';
import { EditsData } from '../../core/pending-changes';
import { Session } from '../../core/session';
import { ProblemAlert } from '../../layout/problem-alert';
import { PhotoControls, ProductPhotos, photoGroup } from '../products/product-photos';
import { BundleItems, ItemControls, itemGroup } from './bundle-items';
import { BundleStore } from './bundle-store';

@Component({
  selector: 'spa-bundle-form',
  imports: [BundleItems, ProblemAlert, ProductPhotos, ReactiveFormsModule, TextArea, TextField],
  host: { class: 'block' },
  template: `
    @if (store.bundle(); as bundle) {
      <form [formGroup]="form" (ngSubmit)="save($event, bundle)" novalidate>
        <fieldset class="min-w-0 space-y-6" [disabled]="!canEdit">
          <legend class="sr-only">Datos del combo</legend>
          <spa-bundle-items [list]="form.controls.items" [canEdit]="canEdit" />
          <section class="card space-y-4" aria-labelledby="datos">
            <h2 id="datos" class="font-semibold">Datos</h2>
            <sps-text-field label="Nombre" [control]="form.controls.name" />
            <sps-text-field
              label="Código (SKU)"
              [patternError]="skuError"
              [control]="form.controls.sku"
            />
            <sps-text-field
              label="Dirección en la tienda"
              [hint]="slugHint()"
              [patternError]="slugError"
              [control]="form.controls.slug"
            />
            <sps-text-area
              label="Descripción"
              [rows]="4"
              [optional]="true"
              [control]="form.controls.description"
            />
          </section>
          <spa-product-photos [photos]="form.controls.images" [productName]="bundle.name" />
        </fieldset>
        <spa-problem-alert
          class="mt-4 block empty:hidden"
          [problem]="saving.problem()"
          (reload)="reload()"
        />
        @if (canEdit) {
          <button class="btn btn-primary mt-6" [disabled]="saving.pending()">Guardar combo</button>
        }
      </form>
    }
  `,
})
export class BundleForm implements EditsData {
  protected readonly store = inject(BundleStore);
  protected readonly canEdit = inject(Session).has('bundles.update');
  protected readonly slugError = SLUG_ERROR;
  protected readonly skuError = SKU_ERROR;
  protected readonly saving = new Submission();
  private readonly api = inject(BundleApi);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly form = this.fb.group({
    name: ['', [requiredText, Validators.maxLength(120)]],
    slug: ['', SLUG_VALIDATORS],
    sku: ['', SKU_VALIDATORS],
    description: ['', Validators.maxLength(4000)],
    items: new FormArray<FormGroup<ItemControls>>([]),
    images: new FormArray<FormGroup<PhotoControls>>([]),
  });
  private readonly slug = toSignal(this.form.controls.slug.valueChanges);
  protected readonly slugHint = computed(() => {
    const bundle = this.store.bundle();
    return bundle?.wasPublished && this.slug() !== bundle.slug
      ? 'La dirección anterior llevará a la nueva.'
      : `/combos/${this.slug() ?? ''}`;
  });

  constructor() {
    effect(() => {
      const bundle = this.store.bundle();
      // Publicar o cambiar el precio no debe borrar lo que se está escribiendo.
      if (bundle && !this.form.dirty) {
        this.fill(bundle);
      }
    });
  }

  hasChanges(): boolean {
    return this.form.dirty;
  }

  protected async save(event: Event, bundle: Bundle): Promise<void> {
    this.store.notice.set('');
    // Lo que el servidor rechazó de una lista puede haberse arreglado en otra página.
    const { items, images } = this.form.controls;
    for (const entry of [...items.controls, ...images.controls.map((i) => i.controls.imageId)]) {
      entry.updateValueAndValidity();
    }
    await this.saving.submit(event, this.form, async () => {
      const { items, images, ...data } = this.form.getRawValue();
      const saved = await this.api.update(bundle, {
        ...data,
        items: items.map(({ product, quantity }) => ({
          productId: product.productId,
          quantity: Number(quantity),
        })),
        images: images.map((photo) => ({ imageId: photo.imageId!.id, alt: photo.alt })),
      });
      this.form.markAsPristine();
      this.store.saved(saved, 'Combo guardado.');
    });
  }

  protected reload(): void {
    this.saving.clear();
    this.form.markAsPristine();
    this.store.reload();
  }

  private fill({ name, slug, sku, description, items, images }: Bundle): void {
    const controls = this.form.controls;
    controls.items.clear();
    items.forEach(({ quantity, ...product }) =>
      controls.items.push(itemGroup(this.fb, product, quantity)),
    );
    controls.images.clear();
    images.forEach(({ image, alt }) => controls.images.push(photoGroup(this.fb, image, alt ?? '')));
    this.form.patchValue({ name, slug, sku, description: description ?? '' });
    this.form.markAsPristine();
    this.form.markAsUntouched();
  }
}
