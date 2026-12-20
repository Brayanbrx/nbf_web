import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { SectionType, Submission } from 'shared';
import { map } from 'rxjs';
import { ADMIN, Page } from '../../core/api';
import { Brand, CatalogApi, PageSection } from '../../core/catalog-api';
import { EditsData } from '../../core/pending-changes';
import { PRODUCT_STATUS, ProductSummary } from '../../core/product-api';
import { Session } from '../../core/session';
import { ProblemAlert } from '../../layout/problem-alert';
import {
  HOME_ONLY,
  SECTION_NAMES,
  SectionGroup,
  fillSections,
  newSection,
  readSection,
  sectionGroup,
  writeSection,
} from '../../layout/sections/section-form';
import { SectionsEditor } from '../../layout/sections/sections-editor';
import { BrandPreview } from './brand-preview';
import { BrandStore } from './brand-store';

@Component({
  selector: 'spa-brand-sections-tab',
  imports: [ReactiveFormsModule, BrandPreview, ProblemAlert, SectionsEditor],
  template: `
    @if (store.brand(); as brand) {
      <div class="workspace">
        <form [formGroup]="form" (ngSubmit)="save($event, brand)" novalidate class="min-w-0">
          <spa-sections-editor
            [sections]="sections"
            [types]="types"
            [max]="20"
            [canEdit]="canEdit"
            [pending]="saving.pending()"
            [dirty]="form.dirty"
            [products]="products()"
            [defaults]="defaults"
            note="La portada, historia, destacados y combos se completan automáticamente si faltan. Desmarca «Visible en la tienda» para ocultarlos."
            (previewed)="preview.expand()"
          >
            <div empty class="rounded-brand border border-primary/20 bg-primary-soft p-5">
              <h3 class="font-semibold">Página automática</h3>
              <p class="mt-1 text-sm">
                La tienda usa los datos de la marca y su catálogo. Personaliza la página con una
                plantilla o añade secciones una por una.
              </p>
              @if (canEdit) {
                <button
                  type="button"
                  class="btn btn-primary mt-4"
                  (click)="start(brand)"
                  [disabled]="saving.pending()"
                >
                  Usar plantilla inicial
                </button>
                <p class="mt-2 text-sm text-ink-muted">
                  Portada, destacados, historia si hay descripción y contacto.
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
        <spa-brand-preview
          #preview
          [brand]="brand"
          [theme]="brand.theme"
          [sections]="current() ?? brand.sections"
        />
      </div>
    }
  `,
  styleUrl: '../../layout/sections/workspace.css',
})
export class BrandSectionsTab implements EditsData {
  protected readonly store = inject(BrandStore);
  protected readonly canEdit = inject(Session).has('brands.update');
  private readonly canSeeProducts = inject(Session).has('products.read');
  private readonly found = httpResource<Page<ProductSummary>>(() => {
    const brandId = this.store.brand()?.id;
    return brandId && this.canEdit && this.canSeeProducts
      ? { url: `${ADMIN}/products`, params: { brandId, size: 100 } }
      : undefined;
  });
  protected readonly products = computed(() =>
    (this.found.hasValue() ? this.found.value().items : [])
      .filter((product) => product.status !== 'ARCHIVED')
      .map(({ name, slug, status }) => ({
        slug,
        label: status === 'PUBLISHED' ? name : `${name} (${PRODUCT_STATUS[status]})`,
      })),
  );
  protected readonly types = (Object.keys(SECTION_NAMES) as SectionType[]).filter(
    (type) => !HOME_ONLY.includes(type),
  );
  protected readonly saving = new Submission();
  private readonly editor = viewChild(SectionsEditor);
  private readonly api = inject(CatalogApi);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly form = this.fb.group({ sections: new FormArray<SectionGroup>([]) });
  protected readonly sections = this.form.controls.sections;
  protected readonly current = toSignal(
    this.form.valueChanges.pipe(map(() => this.sections.controls.map(readSection))),
  );

  constructor() {
    effect(() => {
      const brand = this.store.brand();
      if (brand && !this.form.dirty) {
        this.editor()?.reset();
        fillSections(this.fb, this.sections, brand.sections);
      }
    });
  }

  hasChanges(): boolean {
    return this.form.dirty;
  }

  protected readonly defaults = (type: SectionType): Partial<PageSection> => {
    const brand = this.store.brand()!;
    if (type === 'HERO') return { title: brand.name, body: brand.tagline };
    const told = this.sections.controls.some((s) => s.controls.type.value === 'STORY');
    return type === 'STORY' && !told
      ? { title: 'Sobre ' + brand.name, body: brand.description }
      : {};
  };

  protected start(brand: Brand): void {
    if (this.sections.length) return;
    [
      newSection('HERO', this.defaults('HERO')),
      newSection('FEATURED'),
      ...(brand.description ? [newSection('STORY', this.defaults('STORY'))] : []),
      newSection('CONTACT', { title: '¿Tienes alguna pregunta?' }),
    ].forEach((section) => this.sections.push(sectionGroup(this.fb, section)));
    this.editor()?.open(this.sections.at(0));
  }

  protected async save(event: Event, brand: Brand): Promise<void> {
    this.store.notice.set('');
    await this.saving.submit(event, this.form, async () => {
      const saved = await this.api.updateSections(brand, this.sections.controls.map(writeSection));
      this.form.markAsPristine();
      this.store.saved(saved, 'Secciones guardadas.');
    });
    this.editor()?.showInvalid();
  }

  protected reload(): void {
    this.saving.clear();
    this.form.markAsPristine();
    this.store.reload();
  }
}
