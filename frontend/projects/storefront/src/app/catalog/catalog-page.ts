import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink, convertToParamMap } from '@angular/router';
import { formatBs } from 'shared';
import { pageSeo } from '../core/seo';
import { Unavailable } from '../layout/unavailable';
import { CategoryNode } from './catalog-api';
import {
  AVAILABILITIES,
  Filters,
  LISTS,
  ListFilter,
  PRESENTATIONS,
  SORTS,
  isFiltered,
  parseFilters,
  toQueryParams,
} from './catalog-filters';
import { CatalogData } from './catalog.resolvers';
import { ProductGrid } from './product-grid';

interface Option {
  slug: string;
  label: string;
  depth: number;
}

const flatten = (nodes: CategoryNode[], depth = 0): Option[] =>
  nodes.flatMap((node) => [
    { slug: node.slug, label: node.name, depth },
    ...flatten(node.children, depth + 1),
  ]);
const options = (items: { slug: string; name?: string; label?: string }[]): Option[] =>
  items.map((item) => ({ slug: item.slug, label: item.name ?? item.label ?? '', depth: 0 }));

/**
 * Catálogo. Los filtros son un formulario GET: la dirección resultante se puede compartir y funciona aunque
 * JavaScript no cargue; con JavaScript, la misma dirección se abre sin recargar la página.
 */
@Component({
  selector: 'sp-catalog-page',
  imports: [RouterLink, ProductGrid, Unavailable],
  template: `
    <div class="wrap pt-8 pb-14 sm:pt-10 sm:pb-20">
      @if (catalog(); as data) {
        <h1 class="text-headline font-bold text-primary">{{ heading() }}</h1>
        <div class="mt-6 items-start gap-8 lg:grid lg:grid-cols-[15rem_1fr]">
          <form
            #form
            id="filtros"
            method="get"
            action="/productos"
            aria-label="Filtros"
            (submit)="apply($event, form)"
          >
            <input type="hidden" name="buscar" [attr.value]="filters().buscar" />
            <details class="sp-filters">
              <summary class="btn btn-secondary w-full">
                Filtros{{ chips().length ? ' (' + chips().length + ')' : '' }}
              </summary>
              <div class="mt-4 space-y-6 lg:mt-0">
                @for (group of groups(); track group.name) {
                  <fieldset>
                    <legend class="font-medium">{{ group.legend }}</legend>
                    <div class="mt-1 max-h-64 overflow-y-auto">
                      @for (option of group.options; track option.slug) {
                        <label
                          class="flex min-h-11 items-center gap-2 lg:min-h-9"
                          [style.padding-left.rem]="option.depth * 1.25"
                        >
                          <input
                            type="checkbox"
                            class="size-5 shrink-0 accent-primary"
                            [attr.name]="group.name"
                            [attr.value]="option.slug"
                            [attr.checked]="filters()[group.name].includes(option.slug) ? '' : null"
                          />
                          <span class="min-w-0 break-words">{{ option.label }}</span>
                        </label>
                      }
                    </div>
                  </fieldset>
                }
                <fieldset>
                  <legend class="font-medium">Precio en bolivianos</legend>
                  <div class="mt-2 grid grid-cols-2 gap-2">
                    @for (bound of bounds; track bound.name) {
                      <div>
                        <label [attr.for]="bound.name" class="field-label">{{ bound.label }}</label>
                        <input
                          class="input"
                          inputmode="decimal"
                          autocomplete="off"
                          pattern="[0-9]{1,7}([.,][0-9]{1,2})?"
                          title="Un número con 2 decimales como máximo, sin separador de miles"
                          [attr.id]="bound.name"
                          [attr.name]="bound.name"
                          [attr.value]="filters()[bound.name].replace('.', ',') || null"
                        />
                      </div>
                    }
                  </div>
                </fieldset>
                <button class="btn btn-primary w-full">Ver resultados</button>
              </div>
            </details>
          </form>

          <section class="mt-6 min-w-0 lg:mt-0" aria-labelledby="resultados">
            <h2 id="resultados" class="sr-only">Resultados</h2>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <p role="status">
                {{ data.products.total }}
                {{ data.products.total === 1 ? 'producto' : 'productos' }}
              </p>
              <div class="flex items-center gap-2">
                <label for="orden" class="text-sm">Ordenar por</label>
                <select
                  id="orden"
                  form="filtros"
                  name="orden"
                  class="input w-auto"
                  (change)="form.requestSubmit()"
                >
                  <option value="">{{ filters().buscar ? 'Más relevantes' : 'Novedades' }}</option>
                  @for (sort of sorts(); track sort.slug) {
                    <option
                      [attr.value]="sort.slug"
                      [attr.selected]="filters().orden === sort.slug ? '' : null"
                    >
                      {{ sort.label }}
                    </option>
                  }
                </select>
              </div>
            </div>

            @if (chips().length) {
              <ul class="mt-3 flex flex-wrap items-center gap-2" aria-label="Filtros aplicados">
                @for (chip of chips(); track chip.key) {
                  <li>
                    <a
                      routerLink="/productos"
                      [queryParams]="chip.without"
                      class="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary-soft px-4 text-sm hover:underline"
                      [attr.aria-label]="'Quitar filtro ' + chip.label"
                      >{{ chip.label }} <span aria-hidden="true">×</span></a
                    >
                  </li>
                }
                <li><a routerLink="/productos" class="btn-link px-2 text-sm">Quitar todos</a></li>
              </ul>
            }

            @if (data.products.items.length) {
              <sp-product-grid class="mt-6" [products]="data.products.items" [eager]="4" />
              @if (pageCount() > 1) {
                <nav class="mt-10 flex items-center justify-center gap-4" aria-label="Páginas">
                  @if (filters().pagina > 1) {
                    <a
                      routerLink="/productos"
                      [queryParams]="pageParams(filters().pagina - 1)"
                      rel="prev"
                      class="btn btn-secondary"
                      >Anterior</a
                    >
                  }
                  <span>Página {{ filters().pagina }} de {{ pageCount() }}</span>
                  @if (filters().pagina < pageCount()) {
                    <a
                      routerLink="/productos"
                      [queryParams]="pageParams(filters().pagina + 1)"
                      rel="next"
                      class="btn btn-secondary"
                      >Siguiente</a
                    >
                  }
                </nav>
              }
            } @else {
              <div class="card mt-6 space-y-3">
                @if (data.products.total) {
                  <p>Esta página ya no tiene productos.</p>
                  <a routerLink="/productos" [queryParams]="pageParams(1)" class="btn-link"
                    >Ir a la primera página</a
                  >
                } @else if (filtered()) {
                  <h3 class="font-semibold">No encontramos productos con esos filtros</h3>
                  <p class="text-ink-muted">
                    Prueba con otras palabras, quita algún filtro o mira todo el catálogo.
                  </p>
                  <a routerLink="/productos" class="btn btn-primary">Ver todos los productos</a>
                } @else {
                  <p>Todavía no hay productos publicados.</p>
                }
              </div>
            }
          </section>
        </div>
      } @else {
        <sp-unavailable />
      }
    </div>
  `,
})
export class CatalogPage {
  /** Lo entrega el resolver; `null` si la API no respondió. */
  readonly catalog = input.required<CatalogData | null>();

  protected readonly bounds = [
    { name: 'precio-min', label: 'Desde' },
    { name: 'precio-max', label: 'Hasta' },
  ] as const;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly form = viewChild<ElementRef<HTMLFormElement>>('form');
  private readonly queryParams = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly filters = computed(() => parseFilters(this.queryParams()));
  protected readonly filtered = computed(() => isFiltered(this.filters()));
  /** Con una sola marca elegida, el catálogo es el suyo (y viste sus colores). */
  protected readonly heading = computed(() => {
    const [slug, ...others] = this.filters().marca;
    const brand = this.catalog()?.facets.brands.find((option) => option.slug === slug);
    return brand && !others.length ? `Productos de ${brand.name}` : 'Productos';
  });
  protected readonly sorts = computed(() =>
    // Sin búsqueda, «Novedades» ya es el orden de partida.
    SORTS.filter((sort) => sort.slug !== 'novedades' || this.filters().buscar),
  );
  protected readonly pageCount = computed(() => {
    const products = this.catalog()?.products;
    return products ? Math.ceil(products.total / products.size) : 0;
  });

  protected readonly groups = computed(() => {
    const facets = this.catalog()?.facets;
    const all: { name: ListFilter; legend: string; options: Option[] }[] = [
      { name: 'marca', legend: 'Marca', options: options(facets?.brands ?? []) },
      { name: 'categoria', legend: 'Categoría', options: flatten(facets?.categories ?? []) },
      { name: 'objetivo', legend: 'Objetivo', options: options(facets?.goals ?? []) },
      { name: 'presentacion', legend: 'Presentación', options: options(PRESENTATIONS) },
      { name: 'disponibilidad', legend: 'Disponibilidad', options: options(AVAILABILITIES) },
    ];
    return all.filter((group) => group.options.length);
  });

  protected readonly chips = computed(() => {
    const filters = this.filters();
    const without = (change: Partial<Filters>) =>
      toQueryParams({ ...filters, pagina: 1, ...change });
    const lists = LISTS.flatMap((name) =>
      filters[name].map((slug) => ({
        key: `${name}:${slug}`,
        label:
          (name === 'marca' ? 'Marca: ' : '') +
          (this.groups()
            .find((group) => group.name === name)
            ?.options.find((option) => option.slug === slug)?.label ?? slug),
        without: without({ [name]: filters[name].filter((other) => other !== slug) }),
      })),
    );
    const prices = this.bounds
      .filter(({ name }) => filters[name])
      .map(({ name, label }) => ({
        key: name,
        label: `${label} ${formatBs(filters[name])}`,
        without: without({ [name]: '' }),
      }));
    const search = filters.buscar
      ? [{ key: 'buscar', label: `«${filters.buscar}»`, without: without({ buscar: '' }) }]
      : [];
    return [...search, ...lists, ...prices];
  });

  constructor() {
    pageSeo(() => {
      const page = this.filters().pagina;
      const indexable = this.catalog()?.products.items.length && !this.filtered();
      return {
        title: this.heading() + (page > 1 ? `, página ${page}` : ''),
        description:
          'Suplementos, cuidado personal y bienestar: encuentra productos por marca, categoría u objetivo, con precios en bolivianos.',
        path: indexable ? `/productos${page > 1 ? `?pagina=${page}` : ''}` : undefined,
      };
    });
    // Al cambiar la dirección (atrás, quitar un filtro…), los controles vuelven a lo que esta dice.
    let first = true;
    afterRenderEffect(() => {
      this.filters();
      if (!first) {
        this.form()?.nativeElement.reset();
      }
      first = false;
    });
  }

  protected pageParams(page: number) {
    return toQueryParams({ ...this.filters(), pagina: page });
  }

  protected apply(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const params: Record<string, string[]> = {};
    new FormData(form).forEach((value, name) => {
      (params[name] ??= []).push(String(value));
    });
    void this.router.navigate(['/productos'], {
      queryParams: toQueryParams(parseFilters(convertToParamMap(params))),
    });
  }
}
