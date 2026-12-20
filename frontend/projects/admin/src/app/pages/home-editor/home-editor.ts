import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { filter, map } from 'rxjs';
import {
  HOME_THEME,
  HomeTheme,
  HomeDesign,
  SectionType,
  SelectField,
  Submission,
  contrast,
} from 'shared';
import { ADMIN } from '../../core/api';
import { ContentApi, HomeView } from '../../core/content-api';
import { EditsData } from '../../core/pending-changes';
import { Session } from '../../core/session';
import { ColorField } from '../../layout/color-field';
import { LoadState } from '../../layout/load-state';
import { ProblemAlert } from '../../layout/problem-alert';
import {
  SECTION_NAMES,
  SectionGroup,
  fillSections,
  newSection,
  readSection,
  writeSection,
} from '../../layout/sections/section-form';
import { SectionsEditor } from '../../layout/sections/sections-editor';
import { HomePreview } from './home-preview';

const COLORS = [Validators.required, Validators.pattern(/^#[0-9a-f]{6}$/i)];
const INITIAL: SectionType[] = [
  'HERO',
  'GOALS',
  'BRANDS',
  'FEATURED',
  'NEWEST',
  'BUNDLES',
  'BUY_STEPS',
];

@Component({
  selector: 'spa-home-editor',
  imports: [
    ReactiveFormsModule,
    SectionsEditor,
    HomePreview,
    SelectField,
    ColorField,
    LoadState,
    ProblemAlert,
  ],
  templateUrl: './home-editor.html',
  styleUrl: '../../layout/sections/workspace.css',
})
export class HomeEditor implements EditsData {
  protected readonly canEdit = inject(Session).has('settings.update');
  protected readonly page = httpResource<HomeView>(() => ADMIN + '/settings/home');
  protected readonly notice = signal('');
  protected readonly saving = new Submission();
  protected readonly types = Object.keys(SECTION_NAMES) as SectionType[];
  protected readonly hints = {
    HERO: 'El título y el texto también se editan en Ajustes → Textos. Sin banner se muestra un producto con foto o el símbolo de la tienda.',
    FEATURED: 'Combina los destacados de las marcas publicadas, hasta ocho productos.',
    NEWEST: 'Los ocho productos más recientes, sin repetir los destacados visibles.',
    BUNDLES: 'Muestra hasta cuatro combos publicados de toda la tienda.',
    SPOTLIGHT:
      'Elige un producto publicado. Sin selección se usa el primer destacado o el más reciente.',
  };
  protected readonly fonts = [
    { value: 'FIGTREE', label: 'Figtree (institucional)' },
    { value: 'SANS', label: 'Archivo' },
    { value: 'SERIF', label: 'Literata' },
    { value: 'ROUNDED', label: 'Nunito' },
  ];
  protected readonly radii = [
    { value: 'NONE', label: 'Rectas' },
    { value: 'SMALL', label: 'Poco redondeadas' },
    { value: 'MEDIUM', label: 'Redondeadas' },
    { value: 'LARGE', label: 'Muy redondeadas' },
  ];
  private readonly editor = viewChild(SectionsEditor);
  private readonly api = inject(ContentApi);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly theme = this.fb.group({
    primaryColor: [HOME_THEME.primaryColor, COLORS],
    secondaryColor: [HOME_THEME.secondaryColor, COLORS],
    accentColor: [HOME_THEME.accentColor, COLORS],
    backgroundColor: [HOME_THEME.backgroundColor, COLORS],
    textColor: [HOME_THEME.textColor, COLORS],
    font: this.fb.control<HomeTheme['font']>('FIGTREE'),
    radius: this.fb.control<HomeTheme['radius']>('MEDIUM'),
  });
  protected readonly sections = new FormArray<SectionGroup>([]);
  protected readonly form = this.fb.group({ theme: this.theme, sections: this.sections });
  protected readonly appearance = toSignal(
    this.theme.valueChanges.pipe(
      filter(() => this.theme.valid),
      map(() => this.theme.getRawValue()),
    ),
    { initialValue: HOME_THEME },
  );
  protected readonly lowContrast = computed(() => {
    const { primaryColor, textColor, backgroundColor } = this.appearance();
    return [primaryColor, textColor].some((c) => contrast(c, backgroundColor) < 4.5);
  });
  protected readonly usesLogoGreen = computed(() => {
    const { primaryColor, textColor } = this.appearance();
    return [primaryColor, textColor].some((c) => c.toLowerCase() === '#27a22c');
  });
  private readonly visible = toSignal(
    this.sections.valueChanges.pipe(
      map(() =>
        this.sections.controls
          .map(readSection)
          .filter((s) => s.enabled)
          .map((s) => ({
            ...s,
            desktopImage: s.desktopImage?.image ?? null,
            mobileImage: s.mobileImage?.image ?? null,
          })),
      ),
    ),
    { initialValue: [] },
  );
  protected readonly design = computed<HomeDesign>(() => ({
    theme: this.appearance(),
    sections: this.visible(),
  }));

  constructor() {
    effect(() => {
      if (!this.page.hasValue() || this.form.dirty) return;
      const page = this.page.value();
      this.editor()?.reset();
      this.theme.reset(page.theme ?? HOME_THEME);
      fillSections(this.fb, this.sections, page.sections, true);
      this.form.markAsPristine();
    });
  }

  hasChanges() {
    return this.form.dirty;
  }

  protected readonly defaults = (type: SectionType) =>
    type === 'HERO'
      ? { title: this.page.value()?.heroTitle, body: this.page.value()?.heroText }
      : {};

  protected resetTheme() {
    this.theme.reset(HOME_THEME);
    this.theme.markAsDirty();
  }

  protected template() {
    this.editor()?.reset();
    fillSections(
      this.fb,
      this.sections,
      INITIAL.map((type) => newSection(type, this.defaults(type))),
      true,
    );
    this.sections.markAsDirty();
  }

  protected async save(event: Event, appearancePanel: HTMLDetailsElement) {
    if (!this.canEdit || !this.visible().length) return;
    if (this.theme.invalid) appearancePanel.open = true;
    this.notice.set('');
    await this.saving.submit(event, this.form, async () => {
      const saved = await this.api.updateHome(
        this.theme.getRawValue(),
        this.sections.controls.map(writeSection),
        this.page.value()!.version,
      );
      this.form.markAsPristine();
      this.page.set(saved);
      this.notice.set('Página de inicio guardada. Recarga la tienda para ver los cambios.');
    });
    this.editor()?.showInvalid();
  }

  protected reload() {
    this.saving.clear();
    this.form.markAsPristine();
    this.page.reload();
  }
}
