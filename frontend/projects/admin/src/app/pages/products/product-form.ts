import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { SelectField, Submission, TextArea, TextField, requiredText } from 'shared';
import { SKU_ERROR, SKU_VALIDATORS, SLUG_ERROR, SLUG_VALIDATORS } from '../../core/catalog-forms';
import { EditsData } from '../../core/pending-changes';
import { AVAILABILITY, PRESENTATION, Product, ProductApi, toOptions } from '../../core/product-api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { ProblemAlert } from '../../layout/problem-alert';
import { toRows } from '../categories/category-tree';
import { PhotoControls, ProductPhotos, photoGroup } from './product-photos';
import { ProductStore } from './product-store';

@Component({
  selector: 'spa-product-form',
  imports: [
    ReactiveFormsModule,
    LoadState,
    ProblemAlert,
    ProductPhotos,
    SelectField,
    TextArea,
    TextField,
  ],
  host: { class: 'block' },
  template: `
    <spa-load-state [resource]="store.options" />
    @if (store.product(); as product) {
      @if (store.options.hasValue()) {
        <form [formGroup]="form" (ngSubmit)="save($event, product)" novalidate>
          <fieldset class="min-w-0 space-y-6" [disabled]="!canEdit">
            <legend class="sr-only">Datos del producto</legend>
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
              <sps-select-field
                label="Categoría"
                hint="Hace falta para publicar."
                [options]="categories()"
                [control]="form.controls.categoryId"
              />
              <div class="grid gap-4 sm:grid-cols-2">
                <sps-select-field
                  label="Disponibilidad"
                  hint="Agotado se sigue viendo, pero no se puede pedir."
                  [options]="availabilities"
                  [control]="form.controls.availability"
                />
                <sps-select-field
                  label="Presentación"
                  [options]="presentations"
                  [control]="form.controls.presentation"
                />
              </div>
              <sps-text-field
                label="Contenido neto"
                hint="Por ejemplo, 60 cápsulas o 500 g."
                [optional]="true"
                [control]="form.controls.netContent"
              />
              @if (goals().length) {
                <fieldset>
                  <legend class="field-label">Objetivos de bienestar</legend>
                  <div class="flex flex-wrap gap-x-6">
                    @for (goal of goals(); track goal.id) {
                      <label class="flex min-h-11 items-center gap-2">
                        <input
                          #box
                          type="checkbox"
                          class="size-5 accent-primary"
                          [checked]="selectedGoals().includes(goal.id)"
                          (change)="toggleGoal(goal.id, box.checked)"
                        />
                        {{ goal.name }}{{ goal.active ? '' : ' (desactivado)' }}
                      </label>
                    }
                  </div>
                </fieldset>
              }
            </section>

            <spa-product-photos [photos]="form.controls.images" [productName]="product.name" />

            <section class="card space-y-4" aria-labelledby="textos">
              <h2 id="textos" class="font-semibold">Información para el cliente</h2>
              <p class="text-sm text-ink-muted">
                Copia los textos del envase o del material aprobado por la marca. Lo que dejes vacío
                no aparece en la tienda.
              </p>
              <sps-text-area
                label="Descripción"
                hint="La primera línea sale destacada. Deja una línea en blanco entre párrafos y empieza con «- » cada punto de una lista."
                [rows]="8"
                [optional]="true"
                [control]="form.controls.description"
              />
              <sps-text-area
                label="Ingredientes"
                [optional]="true"
                [control]="form.controls.ingredients"
              />
              <sps-text-area
                label="Modo de uso"
                [rows]="3"
                [optional]="true"
                [control]="form.controls.directions"
              />
              <sps-text-area
                label="Advertencias"
                [rows]="3"
                [optional]="true"
                [control]="form.controls.warnings"
              />
              <sps-text-area
                label="Alérgenos"
                [rows]="2"
                [optional]="true"
                [control]="form.controls.allergens"
              />
            </section>
          </fieldset>
          <spa-problem-alert
            class="mt-4 block empty:hidden"
            [problem]="saving.problem()"
            (reload)="reload()"
          />
          @if (canEdit) {
            <button class="btn btn-primary mt-6" [disabled]="saving.pending()">
              Guardar producto
            </button>
          }
        </form>
      }
    }
  `,
})
export class ProductForm implements EditsData {
  protected readonly store = inject(ProductStore);
  protected readonly canEdit = inject(Session).has('products.update');
  protected readonly slugError = SLUG_ERROR;
  protected readonly skuError = SKU_ERROR;
  protected readonly availabilities = toOptions(AVAILABILITY);
  protected readonly presentations = toOptions(PRESENTATION);
  protected readonly saving = new Submission();
  private readonly api = inject(ProductApi);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly form = this.fb.group({
    name: ['', [requiredText, Validators.maxLength(120)]],
    slug: ['', SLUG_VALIDATORS],
    sku: ['', SKU_VALIDATORS],
    categoryId: '',
    presentation: ['', Validators.required],
    availability: ['', Validators.required],
    netContent: ['', Validators.maxLength(80)],
    description: ['', Validators.maxLength(4000)],
    ingredients: ['', Validators.maxLength(4000)],
    directions: ['', Validators.maxLength(2000)],
    warnings: ['', Validators.maxLength(2000)],
    allergens: ['', Validators.maxLength(1000)],
    goalIds: this.fb.control<string[]>([]),
    images: new FormArray<FormGroup<PhotoControls>>([]),
  });
  protected readonly selectedGoals = toSignal(this.form.controls.goalIds.valueChanges, {
    initialValue: [],
  });
  private readonly slug = toSignal(this.form.controls.slug.valueChanges);
  protected readonly slugHint = computed(() => {
    const product = this.store.product();
    return product?.wasPublished && this.slug() !== product.slug
      ? 'La dirección anterior llevará a la nueva.'
      : `/productos/${this.slug() ?? ''}`;
  });
  /** Las desactivadas solo aparecen si el producto ya estaba en una. */
  protected readonly categories = computed(() => {
    const path: string[] = [];
    return toRows(this.store.options.value()?.categories ?? [])
      .map(({ category, depth }) => {
        path.length = depth;
        path.push(category.name);
        return { value: category.id, label: path.join(' › '), active: category.active };
      })
      .filter((option) => option.active || option.value === this.store.product()?.categoryId);
  });
  protected readonly goals = computed(() =>
    (this.store.options.value()?.goals ?? []).filter(
      (goal) => goal.active || this.store.product()?.goalIds.includes(goal.id),
    ),
  );

  constructor() {
    effect(() => {
      const product = this.store.product();
      // Publicar o cambiar el precio no debe borrar lo que se está escribiendo.
      if (product && !this.form.dirty) {
        this.fill(product);
      }
    });
  }

  hasChanges(): boolean {
    return this.form.dirty;
  }

  protected toggleGoal(id: string, checked: boolean): void {
    const control = this.form.controls.goalIds;
    const others = control.value.filter((goal) => goal !== id);
    control.setValue(checked ? [...others, id] : others);
    control.markAsDirty();
  }

  protected async save(event: Event, product: Product): Promise<void> {
    this.store.notice.set('');
    await this.saving.submit(event, this.form, async () => {
      const { images, categoryId, ...data } = this.form.getRawValue();
      const saved = await this.api.update(product, {
        ...data,
        categoryId: categoryId || null,
        images: images.map((photo) => ({ imageId: photo.imageId!.id, alt: photo.alt })),
      });
      this.form.markAsPristine();
      this.store.saved(saved, 'Producto guardado.');
    });
  }

  protected reload(): void {
    this.saving.clear();
    this.form.markAsPristine();
    this.store.reload();
  }

  private fill(product: Product): void {
    const photos = this.form.controls.images;
    photos.clear();
    product.images.forEach(({ image, alt }) => photos.push(photoGroup(this.fb, image, alt ?? '')));
    this.form.reset({
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      categoryId: product.categoryId ?? '',
      presentation: product.presentation,
      availability: product.availability,
      netContent: product.netContent ?? '',
      description: product.description ?? '',
      ingredients: product.ingredients ?? '',
      directions: product.directions ?? '',
      warnings: product.warnings ?? '',
      allergens: product.allergens ?? '',
      goalIds: product.goalIds,
      images: product.images.map(({ image, alt }) => ({ imageId: image, alt: alt ?? '' })),
    });
  }
}
