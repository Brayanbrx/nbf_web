import { Component, OnInit, computed, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Modal, SelectField, Submission, TextField, requiredText } from 'shared';
import { CatalogApi, Category } from '../../core/catalog-api';
import { SLUG_ERROR, SLUG_VALIDATORS, suggestSlug } from '../../core/catalog-forms';
import { ProblemAlert } from '../../layout/problem-alert';
import { parentOptions } from './category-tree';

const NO_PARENT = 'none';

@Component({
  selector: 'spa-category-dialog',
  imports: [ReactiveFormsModule, Modal, ProblemAlert, SelectField, TextField],
  template: `
    <sps-modal
      [heading]="category() ? 'Editar categoría' : 'Nueva categoría'"
      (dismissed)="closed.emit()"
    >
      <form [formGroup]="form" (ngSubmit)="save($event)" novalidate class="space-y-4">
        <sps-text-field label="Nombre" [control]="form.controls.name" />
        <sps-text-field
          label="Dirección en la tienda"
          [patternError]="slugError"
          [control]="form.controls.slug"
        />
        <sps-select-field
          label="Dentro de"
          [options]="parents()"
          [control]="form.controls.parentId"
        />
        @if (category()) {
          <label class="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              class="size-5 accent-primary"
              [formControl]="form.controls.active"
            />
            Activa: se puede usar y se ve en la tienda
          </label>
        }
        <spa-problem-alert
          class="block empty:hidden"
          [problem]="saving.problem()"
          (reload)="saved.emit('')"
        />
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="btn btn-secondary" (click)="closed.emit()">Cancelar</button>
          <button class="btn btn-primary" [disabled]="saving.pending()">Guardar categoría</button>
        </div>
      </form>
    </sps-modal>
  `,
})
export class CategoryDialog implements OnInit {
  /** Sin categoría, crea una nueva. */
  readonly category = input.required<Category | null>();
  readonly categories = input.required<Category[]>();
  readonly closed = output<void>();
  readonly saved = output<string>();

  protected readonly slugError = SLUG_ERROR;
  protected readonly saving = new Submission();
  protected readonly parents = computed(() => [
    { value: NO_PARENT, label: 'Ninguna: es principal' },
    ...parentOptions(this.categories(), this.category()),
  ]);
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [requiredText, Validators.maxLength(80)]],
    slug: ['', SLUG_VALIDATORS],
    parentId: [NO_PARENT],
    active: [true],
  });
  private readonly api = inject(CatalogApi);

  constructor() {
    suggestSlug(this.form.controls.name, this.form.controls.slug);
  }

  ngOnInit(): void {
    const category = this.category();
    if (category) {
      const { name, slug, parentId, active } = category;
      this.form.setValue({ name, slug, parentId: parentId ?? NO_PARENT, active });
      // Al editar, cambiar el nombre no cambia la dirección.
      this.form.controls.slug.markAsDirty();
    }
  }

  protected async save(event: Event): Promise<void> {
    await this.saving.submit(event, this.form, async () => {
      const { active, parentId, ...data } = this.form.getRawValue();
      const body = { ...data, parentId: parentId === NO_PARENT ? null : parentId };
      const category = this.category();
      if (category) {
        await this.api.updateCategory(category, { ...body, active });
      } else {
        await this.api.createCategory(body);
      }
      this.saved.emit(category ? 'Categoría guardada.' : 'Categoría creada.');
    });
  }
}
