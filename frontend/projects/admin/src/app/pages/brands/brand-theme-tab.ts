import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { SelectField, Submission } from 'shared';
import { debounceTime, filter, map } from 'rxjs';
import { ADMIN } from '../../core/api';
import { Brand, CatalogApi, MediaAsset, ThemeCheck, ThemeValues } from '../../core/catalog-api';
import { EditsData } from '../../core/pending-changes';
import { Session } from '../../core/session';
import { ColorField } from '../../layout/color-field';
import { ImageField } from '../../layout/image-field';
import { ProblemAlert } from '../../layout/problem-alert';
import { BrandPreview } from './brand-preview';
import { BrandStore } from './brand-store';

const COLOR = [Validators.required, Validators.pattern(/^#[0-9a-f]{6}$/i)];
const FONTS = [
  { value: 'SANS', label: 'Archivo (moderna)' },
  { value: 'SERIF', label: 'Literata (clásica)' },
  { value: 'ROUNDED', label: 'Nunito (redondeada)' },
];
const RADII = [
  { value: 'NONE', label: 'Rectas' },
  { value: 'SMALL', label: 'Poco redondeadas' },
  { value: 'MEDIUM', label: 'Redondeadas' },
  { value: 'LARGE', label: 'Muy redondeadas' },
];

@Component({
  selector: 'spa-brand-theme-tab',
  imports: [ReactiveFormsModule, BrandPreview, ColorField, ImageField, ProblemAlert, SelectField],
  template: `
    @if (store.brand(); as brand) {
      <div class="grid max-w-6xl items-start gap-6 xl:grid-cols-2">
        <form [formGroup]="form" (ngSubmit)="save($event, brand)" novalidate class="card">
          <fieldset class="min-w-0 space-y-4" [disabled]="!canEdit">
            <legend class="sr-only">Aspecto de la marca</legend>
            <div class="grid gap-4 sm:grid-cols-2">
              <spa-color-field
                label="Color principal"
                hint="Títulos, enlaces y botones."
                [control]="form.controls.primaryColor"
              />
              <spa-color-field label="Color secundario" [control]="form.controls.secondaryColor" />
              <spa-color-field label="Color de acento" [control]="form.controls.accentColor" />
              <spa-color-field label="Color de fondo" [control]="form.controls.backgroundColor" />
              <spa-color-field label="Color del texto" [control]="form.controls.textColor" />
              <sps-select-field label="Letra" [options]="fonts" [control]="form.controls.font" />
              <sps-select-field
                label="Esquinas"
                [options]="radii"
                [control]="form.controls.radius"
              />
            </div>
            <spa-image-field
              label="Ícono de la pestaña"
              purpose="FAVICON"
              [optional]="true"
              [control]="form.controls.favicon"
            />
          </fieldset>
          <div class="mt-4" role="status">
            @if (checks(); as list) {
              @if (list.length) {
                <div class="alert border-warning/50 bg-warning/5">
                  <p class="font-medium">Puedes guardar, pero conviene ajustar:</p>
                  <ul class="mt-1 list-disc pl-5">
                    @for (check of list; track check.code) {
                      <li>{{ check.message }}</li>
                    }
                  </ul>
                </div>
              } @else {
                <p class="text-sm text-success">✓ Los colores se leen bien.</p>
              }
            }
          </div>
          <spa-problem-alert
            class="mt-4 block empty:hidden"
            [problem]="saving.problem()"
            (reload)="reload()"
          />
          @if (canEdit) {
            <button class="btn btn-primary mt-6" [disabled]="saving.pending()">
              Guardar aspecto
            </button>
          }
        </form>
        <div class="xl:sticky xl:top-6">
          <h2 class="mb-2 font-semibold">Vista previa</h2>
          <spa-brand-preview
            [name]="brand.name"
            [logo]="brand.logo"
            [theme]="theme() ?? brand.theme"
            [sections]="brand.sections"
          />
        </div>
      </div>
    }
  `,
})
export class BrandThemeTab implements EditsData {
  protected readonly store = inject(BrandStore);
  protected readonly canEdit = inject(Session).has('brands.update');
  protected readonly fonts = FONTS;
  protected readonly radii = RADII;
  protected readonly saving = new Submission();
  protected readonly form = inject(NonNullableFormBuilder).group({
    primaryColor: ['#000000', COLOR],
    secondaryColor: ['#000000', COLOR],
    accentColor: ['#000000', COLOR],
    backgroundColor: ['#ffffff', COLOR],
    textColor: ['#000000', COLOR],
    font: ['SANS', Validators.required],
    radius: ['MEDIUM', Validators.required],
    favicon: new FormControl<MediaAsset | null>(null),
  });
  /** Último tema válido: mientras se escribe un color, la vista previa conserva el anterior. */
  protected readonly theme = toSignal(
    this.form.valueChanges.pipe(
      filter(() => this.form.valid),
      map(() => this.values()),
    ),
  );
  private readonly settled = toSignal(
    this.form.valueChanges.pipe(
      debounceTime(300),
      filter(() => this.form.valid),
      map(() => this.values()),
    ),
  );
  private readonly check = httpResource<ThemeCheck[]>(() => {
    const body = this.settled();
    return body && { url: `${ADMIN}/brands/theme-check`, method: 'POST', body };
  });
  protected readonly checks = computed(() =>
    this.check.hasValue() ? this.check.value() : undefined,
  );
  private readonly api = inject(CatalogApi);

  constructor() {
    effect(() => {
      const brand = this.store.brand();
      if (brand && !this.form.dirty) {
        this.form.reset(brand.theme);
      }
    });
  }

  hasChanges(): boolean {
    return this.form.dirty;
  }

  protected async save(event: Event, brand: Brand): Promise<void> {
    this.store.notice.set('');
    await this.saving.submit(event, this.form, async () => {
      const faviconId = this.form.controls.favicon.value?.id ?? null;
      const saved = await this.api.updateTheme(brand, { ...this.values(), faviconId });
      this.form.markAsPristine();
      this.store.saved(saved, 'Aspecto guardado.');
    });
  }

  protected reload(): void {
    this.saving.clear();
    this.form.markAsPristine();
    this.store.reload();
  }

  private values(): ThemeValues {
    const values: Partial<ReturnType<typeof this.form.getRawValue>> = this.form.getRawValue();
    delete values.favicon;
    return values as ThemeValues;
  }
}
