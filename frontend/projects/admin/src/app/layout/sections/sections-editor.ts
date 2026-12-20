import { CdkDrag, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { SectionType, TextArea, TextField } from 'shared';
import { map, startWith, switchMap } from 'rxjs';
import { MediaPurpose, PageSection } from '../../core/catalog-api';
import { ImageField } from '../image-field';
import { OrderButtons } from '../order-buttons';
import {
  LIBRARY,
  LISTS,
  OPTIONAL_LIST,
  OPTIONAL_TITLE,
  SECTION_NAMES,
  SINGLE,
  SectionGroup,
  itemGroup,
  newSection,
  readSection,
  sectionGroup,
} from './section-form';

/**
 * Editor de las secciones de una página, dentro del formulario que las guarda. Lo usan las marcas y los
 * productos: cada uno dice qué secciones ofrece. El aviso de página vacía se proyecta con `empty`.
 */
@Component({
  selector: 'spa-sections-editor',
  imports: [
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    ReactiveFormsModule,
    ImageField,
    OrderButtons,
    TextArea,
    TextField,
  ],
  host: { class: 'block min-w-0' },
  templateUrl: './sections-editor.html',
  styleUrl: './sections-editor.css',
})
export class SectionsEditor {
  readonly sections = input.required<FormArray<SectionGroup>>();
  readonly types = input.required<SectionType[]>();
  readonly max = input.required<number>();
  readonly canEdit = input.required<boolean>();
  readonly pending = input.required<boolean>();
  readonly dirty = input.required<boolean>();
  readonly home = input(false);
  readonly saveLabel = input('Guardar secciones');
  readonly imagePurpose = input<MediaPurpose>('BANNER_DESKTOP');
  /** Permite elegir el fondo y el lado de la imagen. */
  readonly styled = input(false);
  /** Sección única que siempre cierra la página. */
  readonly last = input<SectionType | null>(null);
  readonly names = input<Partial<Record<SectionType, string>>>({});
  readonly hints = input<Partial<Record<SectionType, string>>>({});
  readonly note = input('');
  readonly products = input<{ slug: string; label: string }[]>([]);
  /** Con qué empieza una sección nueva. */
  readonly defaults = input<(type: SectionType) => Partial<PageSection>>(() => ({}));
  readonly previewed = output<void>();

  protected readonly library = LIBRARY;
  protected readonly lists = LISTS;
  protected readonly optionalList = OPTIONAL_LIST;
  protected readonly optionalTitle = OPTIONAL_TITLE;
  protected readonly active = signal<SectionGroup | null>(null);
  protected readonly browsing = signal(false);
  protected readonly removed = signal<{ value: PageSection; index: number } | null>(null);
  /** Se actualiza con cualquier cambio del formulario: valores, errores o secciones. */
  protected readonly rows = toSignal(
    toObservable(this.sections).pipe(
      switchMap((sections) =>
        sections.events.pipe(
          startWith(null),
          map(() => [...sections.controls]),
        ),
      ),
    ),
    { initialValue: [] },
  );
  protected readonly available = computed(() => {
    const used = this.rows().map((section) => section.controls.type.value);
    return used.length >= this.max()
      ? []
      : this.types().filter((type) => !this.single(type) || !used.includes(type));
  });
  /** Hasta dónde se pueden mover las secciones. */
  protected readonly movable = computed(() => {
    const rows = this.rows();
    return rows.length - (rows.length && this.pinned(rows.at(-1)!) ? 1 : 0);
  });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Olvida la sección abierta y la última que se quitó. */
  reset(): void {
    this.active.set(null);
    this.removed.set(null);
    this.browsing.set(false);
  }

  open(section: SectionGroup): void {
    this.reset();
    this.active.set(section);
    this.sections().markAsDirty();
    const index = this.sections().controls.indexOf(section);
    afterNextRender(
      () => {
        const row = this.host.nativeElement.querySelectorAll<HTMLElement>('.row')[index];
        row?.querySelector<HTMLButtonElement>('.toggle')?.focus({ preventScroll: true });
        row?.scrollIntoView?.({ block: 'start' });
      },
      { injector: this.injector },
    );
  }

  /** Abre la primera sección con errores. */
  showInvalid(): void {
    const invalid = this.sections().controls.find((section) => section.invalid);
    if (invalid) this.active.set(invalid);
  }

  protected name(type: SectionType): string {
    return this.names()[type] ?? SECTION_NAMES[type];
  }

  protected hint(type: SectionType): string {
    return this.hints()[type] ?? LIBRARY[type].hint;
  }

  protected single(type: SectionType): boolean {
    return SINGLE.has(type) || type === this.last();
  }

  protected pinned(section: SectionGroup): boolean {
    return section.controls.type.value === this.last();
  }

  protected listed(slug: string): boolean {
    return this.products().some((product) => product.slug === slug);
  }

  protected add(type: SectionType): void {
    if (!this.available().includes(type)) return;
    this.insert(this.sections().length, newSection(type, this.defaults()(type)));
  }

  protected duplicate(index: number, section: SectionGroup): void {
    if (this.single(section.controls.type.value) || this.sections().length >= this.max()) return;
    this.insert(index + 1, readSection(section));
  }

  protected undoRemove(): void {
    const removed = this.removed();
    if (!removed || !this.available().includes(removed.value.type)) return;
    this.insert(removed.index, removed.value);
  }

  protected remove(index: number, section: SectionGroup): void {
    this.reset();
    this.removed.set({ value: readSection(section), index });
    this.sections().removeAt(index);
    this.sections().markAsDirty();
  }

  protected move(index: number, target: number): void {
    if (index === target || target < 0 || target >= this.movable()) return;
    reorder(this.sections(), index, target);
  }

  protected addItem(section: SectionGroup): void {
    section.controls.items.push(itemGroup(this.fb));
    section.controls.items.markAsDirty();
  }

  protected removeItem(section: SectionGroup, index: number): void {
    section.controls.items.removeAt(index);
    section.controls.items.markAsDirty();
  }

  protected moveItem(section: SectionGroup, from: number, to: number): void {
    reorder(section.controls.items, from, to);
  }

  private insert(index: number, value: PageSection): void {
    const section = sectionGroup(this.fb, value, this.home());
    this.sections().insert(this.pinned(section) ? index : Math.min(index, this.movable()), section);
    this.open(section);
  }
}

function reorder<T extends FormArray>(array: T, from: number, to: number): void {
  const item = array.at(from);
  array.removeAt(from, { emitEvent: false });
  array.insert(to, item);
  array.markAsDirty();
}
