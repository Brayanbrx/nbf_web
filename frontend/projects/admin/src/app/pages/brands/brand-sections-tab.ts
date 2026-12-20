import { Component, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Submission, TextArea, TextField, requiredText } from 'shared';
import { map } from 'rxjs';
import {
  Brand,
  BrandSection,
  CatalogApi,
  Faq,
  MediaAsset,
  SectionType,
} from '../../core/catalog-api';
import { EditsData } from '../../core/pending-changes';
import { Session } from '../../core/session';
import { ImageField } from '../../layout/image-field';
import { OrderButtons } from '../../layout/order-buttons';
import { ProblemAlert } from '../../layout/problem-alert';
import { BrandPreview } from './brand-preview';
import { BrandStore } from './brand-store';

const TYPES: Record<SectionType, string> = {
  HERO: 'Portada',
  STORY: 'Historia',
  FEATURED: 'Productos destacados',
  FAQ: 'Preguntas frecuentes',
};
/** Solo tiene sentido una de cada; la API también lo exige. */
const SINGLE = new Set<SectionType>(['HERO', 'FEATURED']);
const MAX_SECTIONS = 20;

const EMPTY: Omit<BrandSection, 'type'> = {
  title: null,
  body: null,
  buttonLabel: null,
  imageAlt: null,
  desktopImage: null,
  mobileImage: null,
  items: [],
  enabled: true,
};

@Component({
  selector: 'spa-brand-sections-tab',
  imports: [
    ReactiveFormsModule,
    BrandPreview,
    ImageField,
    OrderButtons,
    ProblemAlert,
    TextArea,
    TextField,
  ],
  template: `
    @if (store.brand(); as brand) {
      <div class="grid max-w-6xl items-start gap-6 xl:grid-cols-2">
        <form [formGroup]="form" (ngSubmit)="save($event, brand)" novalidate>
          <fieldset class="min-w-0 space-y-4" [disabled]="!canEdit">
            <legend class="sr-only">Secciones de la página de la marca</legend>
            @for (section of sections.controls; track section; let index = $index) {
              @let type = section.controls.type.value;
              <section class="card space-y-4" [attr.aria-label]="types[type]">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h2 class="font-semibold">{{ types[type] }}</h2>
                  <spa-order-buttons
                    [name]="types[type]"
                    [index]="index"
                    [count]="sections.length"
                    (moved)="move(index, $event)"
                  />
                </div>
                <label class="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    class="size-5 accent-primary"
                    [formControl]="section.controls.enabled"
                  />
                  Visible en la tienda
                </label>
                <sps-text-field
                  label="Título"
                  [optional]="type === 'FEATURED' || type === 'FAQ'"
                  [control]="section.controls.title"
                />
                @if (type !== 'FAQ') {
                  <sps-text-area
                    label="Texto"
                    [optional]="type !== 'STORY'"
                    [rows]="type === 'STORY' ? 8 : 3"
                    [control]="section.controls.body"
                  />
                }
                @if (type === 'HERO') {
                  <sps-text-field
                    label="Texto del botón"
                    hint="Lleva a los productos de la marca. Vacío: «Ver productos»."
                    [optional]="true"
                    [control]="section.controls.buttonLabel"
                  />
                }
                @if (type === 'HERO' || type === 'STORY') {
                  <spa-image-field
                    [label]="type === 'HERO' ? 'Banner para computadora' : 'Imagen'"
                    purpose="BANNER_DESKTOP"
                    [optional]="true"
                    [control]="section.controls.desktopImageId"
                  />
                  @if (type === 'HERO') {
                    <spa-image-field
                      label="Banner para celular"
                      purpose="BANNER_MOBILE"
                      [optional]="true"
                      [control]="section.controls.mobileImageId"
                    />
                  }
                  <sps-text-field
                    label="Descripción de la imagen"
                    hint="Para quien no puede verla. Obligatoria si hay imagen."
                    [control]="section.controls.imageAlt"
                  />
                }
                @if (type === 'FEATURED') {
                  <p class="alert alert-info">Elige los productos en la pestaña «Destacados».</p>
                }
                @if (type === 'FAQ') {
                  @for (item of section.controls.items.controls; track item; let number = $index) {
                    <div
                      class="space-y-3 border-l-4 border-ink/15 pl-4"
                      role="group"
                      [attr.aria-label]="'Pregunta ' + (number + 1)"
                    >
                      <sps-text-field label="Pregunta" [control]="item.controls.question" />
                      <sps-text-area label="Respuesta" [control]="item.controls.answer" />
                      @if (section.controls.items.length > 1) {
                        <button
                          type="button"
                          class="btn-link"
                          (click)="section.controls.items.removeAt(number); form.markAsDirty()"
                        >
                          Quitar pregunta {{ number + 1 }}
                        </button>
                      }
                    </div>
                  }
                  <button
                    type="button"
                    class="btn btn-secondary"
                    (click)="section.controls.items.push(question()); form.markAsDirty()"
                  >
                    Añadir pregunta
                  </button>
                }
                <div>
                  <button type="button" class="btn-link text-danger" (click)="remove(index)">
                    Quitar sección
                  </button>
                </div>
              </section>
            } @empty {
              <p class="card">Todavía no hay secciones. Empieza por la portada.</p>
            }
            @if (canEdit) {
              <div class="card">
                <p class="field-label" id="anadir">Añadir sección</p>
                <div class="flex flex-wrap gap-2" role="group" aria-labelledby="anadir">
                  @for (type of available(); track type) {
                    <button type="button" class="btn btn-secondary" (click)="add(type)">
                      {{ types[type] }}
                    </button>
                  }
                </div>
              </div>
            }
          </fieldset>
          <spa-problem-alert
            class="mt-4 block empty:hidden"
            [problem]="saving.problem()"
            (reload)="reload()"
          />
          @if (canEdit) {
            <button class="btn btn-primary mt-6" [disabled]="saving.pending()">
              Guardar secciones
            </button>
          }
        </form>
        <div class="xl:sticky xl:top-6">
          <h2 class="mb-2 font-semibold">Vista previa</h2>
          <spa-brand-preview
            [name]="brand.name"
            [logo]="brand.logo"
            [theme]="brand.theme"
            [sections]="current() ?? brand.sections"
          />
        </div>
      </div>
    }
  `,
})
export class BrandSectionsTab implements EditsData {
  protected readonly store = inject(BrandStore);
  protected readonly canEdit = inject(Session).has('brands.update');
  protected readonly types = TYPES;
  protected readonly saving = new Submission();
  private readonly api = inject(CatalogApi);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly form = this.fb.group({
    sections: new FormArray<ReturnType<typeof this.section>>([]),
  });
  protected readonly sections = this.form.controls.sections;
  protected readonly current = toSignal(
    this.form.valueChanges.pipe(
      map((): BrandSection[] =>
        this.form.getRawValue().sections.map(({ desktopImageId, mobileImageId, ...section }) => ({
          ...section,
          desktopImage: desktopImageId,
          mobileImage: mobileImageId,
        })),
      ),
    ),
  );

  constructor() {
    effect(() => {
      const brand = this.store.brand();
      if (brand && !this.form.dirty) {
        this.sections.clear({ emitEvent: false });
        brand.sections.forEach((section) =>
          this.sections.push(this.section(section), { emitEvent: false }),
        );
        this.form.updateValueAndValidity();
      }
    });
  }

  hasChanges(): boolean {
    return this.form.dirty;
  }

  protected available(): SectionType[] {
    const used = this.sections.controls.map((section) => section.controls.type.value);
    return this.sections.length >= MAX_SECTIONS
      ? []
      : (Object.keys(TYPES) as SectionType[]).filter(
          (type) => !SINGLE.has(type) || !used.includes(type),
        );
  }

  protected add(type: SectionType): void {
    const section = this.section({ ...EMPTY, type });
    if (type === 'FAQ') {
      section.controls.items.push(this.question());
    }
    this.sections.push(section);
    this.form.markAsDirty();
  }

  protected move(index: number, step: -1 | 1): void {
    const section = this.sections.at(index);
    this.sections.removeAt(index, { emitEvent: false });
    this.sections.insert(index + step, section);
    this.form.markAsDirty();
  }

  protected remove(index: number): void {
    this.sections.removeAt(index);
    this.form.markAsDirty();
  }

  protected question(item?: Faq) {
    return this.fb.group({
      question: [item?.question ?? '', [requiredText, Validators.maxLength(200)]],
      answer: [item?.answer ?? '', [requiredText, Validators.maxLength(2000)]],
    });
  }

  protected async save(event: Event, brand: Brand): Promise<void> {
    this.store.notice.set('');
    await this.saving.submit(event, this.form, async () => {
      const sections = this.form.getRawValue().sections.map((section) => ({
        ...section,
        desktopImageId: section.desktopImageId?.id ?? null,
        mobileImageId: section.mobileImageId?.id ?? null,
      }));
      const saved = await this.api.updateSections(brand, sections);
      this.form.markAsPristine();
      this.store.saved(saved, 'Secciones guardadas.');
    });
  }

  protected reload(): void {
    this.saving.clear();
    this.form.markAsPristine();
    this.store.reload();
  }

  /** Los controles llevan el nombre del campo de la API para recibir sus errores. */
  private section(value: BrandSection) {
    const { type } = value;
    const titled = type === 'HERO' || type === 'STORY';
    return this.fb.group({
      type: [type],
      title: [value.title ?? '', [...(titled ? [requiredText] : []), Validators.maxLength(120)]],
      body: [
        value.body ?? '',
        [...(type === 'STORY' ? [requiredText] : []), Validators.maxLength(4000)],
      ],
      buttonLabel: [value.buttonLabel ?? '', Validators.maxLength(40)],
      imageAlt: [value.imageAlt ?? '', Validators.maxLength(200)],
      desktopImageId: new FormControl<MediaAsset | null>(value.desktopImage),
      mobileImageId: new FormControl<MediaAsset | null>(value.mobileImage),
      items: new FormArray(value.items.map((item) => this.question(item))),
      enabled: [value.enabled],
    });
  }
}
