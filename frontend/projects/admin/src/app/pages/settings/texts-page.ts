import { httpResource } from '@angular/common/http';
import { Component, effect, inject, signal } from '@angular/core';
import { FormArray, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Submission, TextArea, TextField, requiredText } from 'shared';
import { RouterLink } from '@angular/router';
import { ADMIN } from '../../core/api';
import { ContentApi, StoreTexts, TextItem } from '../../core/content-api';
import { EditsData } from '../../core/pending-changes';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { OrderButtons } from '../../layout/order-buttons';
import { ProblemAlert } from '../../layout/problem-alert';

const LISTS = [
  {
    control: 'steps',
    legend: 'Pasos para comprar',
    hint: 'Se ven en «Cómo comprar» y en la página de inicio si activas esa sección.',
    name: 'Paso',
    title: 'Título',
    text: 'Explicación',
    add: 'Añadir paso',
    min: 1,
    max: 8,
  },
  {
    control: 'questions',
    legend: 'Preguntas frecuentes',
    hint: 'Se ven en «Cómo comprar». Sin preguntas, esa parte no aparece.',
    name: 'Pregunta',
    title: 'Pregunta',
    text: 'Respuesta',
    add: 'Añadir pregunta',
    min: 0,
    max: 30,
  },
] as const;

/** Textos de la portada y de «Cómo comprar». */
@Component({
  selector: 'spa-texts-page',
  imports: [
    RouterLink,
    LoadState,
    OrderButtons,
    ProblemAlert,
    ReactiveFormsModule,
    TextArea,
    TextField,
  ],
  template: `
    <p class="max-w-2xl text-ink-muted">
      Se aplican en la tienda al guardar. Los textos de cada marca se cambian en su página, y los
      legales en «Páginas legales».
    </p>
    <p role="status" [class]="notice() ? 'alert alert-success mt-4 max-w-2xl' : ''">
      {{ notice() }}
    </p>
    <div class="mt-6"><spa-load-state [resource]="texts" /></div>
    @if (texts.hasValue()) {
      <form [formGroup]="form" (ngSubmit)="save($event)" novalidate class="max-w-2xl space-y-6">
        <fieldset class="card min-w-0 space-y-4" [disabled]="!canEdit">
          <legend class="sr-only">Portada</legend>
          <h2 class="text-lg font-semibold">Portada</h2>
          <p class="text-sm">
            Cambia las imágenes y la visibilidad de esta sección en
            <a class="btn-link" routerLink="/pagina-de-inicio">Página de inicio</a>.
          </p>
          <sps-text-field
            label="Título de la portada"
            hint="Corto: se ve muy grande. Hasta 80 caracteres."
            [control]="form.controls.heroTitle"
          />
          <sps-text-area
            label="Texto de la portada"
            hint="También es el resumen que muestran los buscadores."
            [control]="form.controls.heroText"
          />
        </fieldset>
        <fieldset class="card min-w-0 space-y-4" [disabled]="!canEdit">
          <legend class="sr-only">Cómo comprar</legend>
          <h2 class="text-lg font-semibold">Cómo comprar</h2>
          <sps-text-area label="Presentación" [control]="form.controls.buyIntro" />
        </fieldset>
        @for (list of lists; track list.control) {
          @let items = form.controls[list.control];
          <fieldset class="card min-w-0 space-y-4" [disabled]="!canEdit">
            <legend class="sr-only">{{ list.legend }}</legend>
            <div>
              <h2 class="text-lg font-semibold">{{ list.legend }}</h2>
              <p class="text-sm text-ink-muted">{{ list.hint }}</p>
            </div>
            @for (item of items.controls; track item; let index = $index) {
              @let name = list.name + ' ' + (index + 1);
              <div
                class="space-y-3 border-l-4 border-ink/15 pl-4"
                role="group"
                [attr.aria-label]="name"
              >
                @if (canEdit) {
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <spa-order-buttons
                      [name]="name.toLowerCase()"
                      [index]="index"
                      [count]="items.length"
                      (moved)="move(items, index, $event)"
                    />
                    @if (items.length > list.min) {
                      <button type="button" class="btn-link" (click)="remove(items, index)">
                        Quitar {{ name.toLowerCase() }}
                      </button>
                    }
                  </div>
                }
                <sps-text-field [label]="list.title" [control]="item.controls.title" />
                <sps-text-area [label]="list.text" [control]="item.controls.text" />
              </div>
            }
            @if (canEdit && items.length < list.max) {
              <button type="button" class="btn btn-secondary" (click)="add(items)">
                {{ list.add }}
              </button>
            }
          </fieldset>
        }
        <spa-problem-alert
          class="block empty:hidden"
          [problem]="saving.problem()"
          (reload)="reload()"
        />
        @if (canEdit) {
          <button class="btn btn-primary" [disabled]="saving.pending()">Guardar textos</button>
        }
      </form>
    }
  `,
})
export class TextsPage implements EditsData {
  protected readonly canEdit = inject(Session).has('settings.update');
  protected readonly lists = LISTS;
  protected readonly texts = httpResource<StoreTexts>(() => `${ADMIN}/settings/texts`);
  protected readonly notice = signal('');
  protected readonly saving = new Submission();
  private readonly api = inject(ContentApi);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly form = this.fb.group({
    heroTitle: ['', [requiredText, Validators.maxLength(80)]],
    heroText: ['', [requiredText, Validators.maxLength(300)]],
    buyIntro: ['', [requiredText, Validators.maxLength(300)]],
    steps: new FormArray<ReturnType<typeof this.item>>([]),
    questions: new FormArray<ReturnType<typeof this.item>>([]),
  });

  constructor() {
    effect(() => {
      const texts = this.texts.hasValue() ? this.texts.value() : undefined;
      if (texts && !this.form.dirty) {
        const { heroTitle, heroText, buyIntro } = texts;
        for (const { control } of LISTS) {
          const list = this.form.controls[control];
          list.clear();
          texts[control].forEach((item) => list.push(this.item(item)));
        }
        this.form.patchValue({ heroTitle, heroText, buyIntro });
        this.form.markAsPristine();
      }
    });
  }

  hasChanges(): boolean {
    return this.form.dirty;
  }

  protected add(list: FormArray<ReturnType<typeof this.item>>): void {
    list.push(this.item());
    list.markAsDirty();
  }

  protected remove(list: FormArray, index: number): void {
    list.removeAt(index);
    list.markAsDirty();
  }

  protected move(list: FormArray, index: number, step: -1 | 1): void {
    const item = list.at(index);
    list.removeAt(index, { emitEvent: false });
    list.insert(index + step, item);
    list.markAsDirty();
  }

  protected async save(event: Event): Promise<void> {
    this.notice.set('');
    await this.saving.submit(event, this.form, async () => {
      const saved = await this.api.updateTexts(
        this.form.getRawValue(),
        this.texts.value()!.version,
      );
      this.form.markAsPristine();
      this.texts.set(saved);
      this.notice.set('Textos guardados. Ya se ven en la tienda.');
    });
  }

  protected reload(): void {
    this.saving.clear();
    this.form.markAsPristine();
    this.texts.reload();
  }

  private item(value?: TextItem) {
    return this.fb.group({
      title: [value?.title ?? '', [requiredText, Validators.maxLength(120)]],
      text: [value?.text ?? '', [requiredText, Validators.maxLength(600)]],
    });
  }
}
