import { Component, effect, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SectionType, Submission, TextField } from 'shared';
import { map } from 'rxjs';
import { EditsData } from '../../core/pending-changes';
import { Product, ProductApi } from '../../core/product-api';
import { Session } from '../../core/session';
import { ProblemAlert } from '../../layout/problem-alert';
import {
  SectionGroup,
  fillSections,
  newSection,
  readSection,
  sectionGroup,
  writeSection,
} from '../../layout/sections/section-form';
import { SectionsEditor } from '../../layout/sections/sections-editor';
import { ProductPreview } from './product-preview';
import { ProductStore } from './product-store';

const TYPES: SectionType[] = ['STORY', 'VIDEO', 'HIGHLIGHTS', 'STEPS', 'STATS', 'CONTACT', 'FAQ'];
const NAMES = { STORY: 'Texto con imagen' };
const HINTS = {
  FAQ: 'Responde dudas sobre este producto. Siempre va al final de la ficha.',
  STEPS: 'Explica cómo se usa o se prepara, en pasos numerados.',
  CONTACT: 'Invita a consultar por WhatsApp sobre este producto.',
};

/** Cómo se presenta el producto en su ficha: frase destacada, secciones, video y preguntas. */
@Component({
  selector: 'spa-product-page-tab',
  imports: [ReactiveFormsModule, ProblemAlert, ProductPreview, SectionsEditor, TextField],
  template: `
    @if (store.product(); as product) {
      <div class="workspace">
        <form [formGroup]="form" (ngSubmit)="save($event, product)" novalidate class="min-w-0">
          <fieldset class="card mb-6 min-w-0" [disabled]="!canEdit || saving.pending()">
            <legend class="sr-only">Presentación</legend>
            <sps-text-field
              label="Frase destacada"
              hint="Va debajo del nombre y en los resultados de búsqueda. Di en una línea qué es y para qué momento."
              [optional]="true"
              [control]="form.controls.summary"
            />
          </fieldset>
          <spa-sections-editor
            [sections]="sections"
            [types]="types"
            [names]="names"
            [hints]="hints"
            [max]="15"
            last="FAQ"
            imagePurpose="PRODUCT"
            [styled]="true"
            [canEdit]="canEdit"
            [pending]="saving.pending()"
            [dirty]="form.dirty"
            saveLabel="Guardar página"
            note="En la ficha van después de la descripción. Los ingredientes, el modo de uso y las advertencias se muestran solos, antes de las preguntas."
            (previewed)="preview.expand()"
          >
            <div empty class="rounded-brand border border-primary/20 bg-primary-soft p-5">
              <h3 class="font-semibold">Ficha básica</h3>
              <p class="mt-1 text-sm">
                La tienda muestra las fotos, el precio y los textos de la pestaña Datos. Añade
                secciones para contar mejor el producto.
              </p>
              @if (canEdit) {
                <button
                  type="button"
                  class="btn btn-primary mt-4"
                  (click)="start()"
                  [disabled]="saving.pending()"
                >
                  Usar plantilla inicial
                </button>
                <p class="mt-2 text-sm text-ink-muted">
                  Características, paso a paso y preguntas frecuentes, listas para completar.
                </p>
              }
            </div>
            <spa-problem-alert
              class="mt-4 block empty:hidden"
              [problem]="saving.problem()"
              (reload)="reload()"
            />
          </spa-sections-editor>
        </form>
        <spa-product-preview
          #preview
          [product]="product"
          [summary]="current()?.summary ?? ''"
          [sections]="current()?.sections ?? product.sections"
        />
      </div>
    }
  `,
  styleUrl: '../../layout/sections/workspace.css',
})
export class ProductPageTab implements EditsData {
  protected readonly store = inject(ProductStore);
  protected readonly canEdit = inject(Session).has('products.update');
  protected readonly types = TYPES;
  protected readonly names = NAMES;
  protected readonly hints = HINTS;
  protected readonly saving = new Submission();
  private readonly editor = viewChild(SectionsEditor);
  private readonly api = inject(ProductApi);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly form = this.fb.group({
    summary: ['', Validators.maxLength(200)],
    sections: new FormArray<SectionGroup>([]),
  });
  protected readonly sections = this.form.controls.sections;
  protected readonly current = toSignal(
    this.form.valueChanges.pipe(
      map(() => ({
        summary: this.form.controls.summary.value.trim(),
        sections: this.sections.controls.map(readSection),
      })),
    ),
  );

  constructor() {
    effect(() => {
      const product = this.store.product();
      // Publicar no debe borrar lo que se está escribiendo.
      if (product && !this.form.dirty) {
        this.editor()?.reset();
        this.form.controls.summary.reset(product.summary ?? '');
        fillSections(this.fb, this.sections, product.sections);
      }
    });
  }

  hasChanges(): boolean {
    return this.form.dirty;
  }

  protected start(): void {
    if (this.sections.length) return;
    [
      newSection('HIGHLIGHTS', { title: 'Por qué elegirlo' }),
      newSection('STEPS', { title: 'Cómo se usa' }),
      newSection('FAQ'),
    ].forEach((section) => this.sections.push(sectionGroup(this.fb, section)));
    this.editor()?.open(this.sections.at(0));
  }

  protected async save(event: Event, product: Product): Promise<void> {
    this.store.notice.set('');
    await this.saving.submit(event, this.form, async () => {
      const saved = await this.api.updatePage(
        product,
        this.form.controls.summary.value,
        this.sections.controls.map(writeSection),
      );
      this.form.markAsPristine();
      this.store.saved(saved, 'Página guardada.');
    });
    this.editor()?.showInvalid();
  }

  protected reload(): void {
    this.saving.clear();
    this.form.markAsPristine();
    this.store.reload();
  }
}
