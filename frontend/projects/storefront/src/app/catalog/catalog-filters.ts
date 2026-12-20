import { ParamMap, Params } from '@angular/router';
import { Availability, Presentation } from './catalog-api';

/** Valores de la dirección compartida, en español, y los de la API. */
export interface Choice<T> {
  slug: string;
  value: T;
  label: string;
}

export const PRESENTATIONS: Choice<Presentation>[] = [
  { slug: 'capsulas', value: 'CAPSULES', label: 'Cápsulas' },
  { slug: 'polvo', value: 'POWDER', label: 'Polvo' },
  { slug: 'bebida', value: 'DRINK', label: 'Bebida' },
  { slug: 'crema', value: 'CREAM', label: 'Crema' },
  { slug: 'otra', value: 'OTHER', label: 'Otra' },
];

export const AVAILABILITIES: Choice<Availability>[] = [
  { slug: 'disponible', value: 'AVAILABLE', label: 'Disponible' },
  { slug: 'a-pedido', value: 'ON_REQUEST', label: 'A pedido' },
  { slug: 'agotado', value: 'OUT_OF_STOCK', label: 'Agotado' },
];

export const SORTS: Choice<string>[] = [
  { slug: 'novedades', value: 'NEWEST', label: 'Novedades' },
  { slug: 'precio-menor', value: 'PRICE_ASC', label: 'Menor precio' },
  { slug: 'precio-mayor', value: 'PRICE_DESC', label: 'Mayor precio' },
  { slug: 'nombre', value: 'NAME', label: 'Nombre (A–Z)' },
];

export const labelOf = <T>(choices: Choice<T>[], value: T): string =>
  choices.find((choice) => choice.value === value)?.label ?? '';

/** Filtros con varios valores: se combinan con «o» entre sí y con «y» entre filtros. */
export const LISTS = ['marca', 'categoria', 'objetivo', 'presentacion', 'disponibilidad'] as const;
export type ListFilter = (typeof LISTS)[number];

export type Filters = Record<ListFilter, string[]> & {
  buscar: string;
  'precio-min': string;
  'precio-max': string;
  orden: string;
  /** Desde 1, como se muestra. */
  pagina: number;
};

const MAX_VALUES = 50;
const MAX_TEXT = 100;
const AMOUNT = /^\d{1,7}(\.\d{1,2})?$/;
const SLUG = /^[a-z0-9-]{1,100}$/;

/** Lo que no se entiende se ignora: una dirección mal copiada muestra productos, no un error. */
export function parseFilters(params: ParamMap): Filters {
  const list = (name: ListFilter) =>
    [...new Set(params.getAll(name))].filter((value) => SLUG.test(value)).slice(0, MAX_VALUES);
  const known = (name: ListFilter, choices: Choice<unknown>[]) =>
    list(name).filter((slug) => choices.some((choice) => choice.slug === slug));
  const amount = (name: string) => {
    const value = (params.get(name) ?? '').trim().replace(',', '.');
    return AMOUNT.test(value) ? value : '';
  };
  const order = params.get('orden') ?? '';
  const page = params.get('pagina') ?? '';
  return {
    buscar: (params.get('buscar') ?? '').trim().slice(0, MAX_TEXT),
    marca: list('marca'),
    categoria: list('categoria'),
    objetivo: list('objetivo'),
    presentacion: known('presentacion', PRESENTATIONS),
    disponibilidad: known('disponibilidad', AVAILABILITIES),
    'precio-min': amount('precio-min'),
    'precio-max': amount('precio-max'),
    orden: SORTS.some((sort) => sort.slug === order) ? order : '',
    pagina: /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1,
  };
}

/** Parámetros de la dirección: solo lo que se está usando. */
export function toQueryParams(filters: Filters): Params {
  const { pagina, ...rest } = filters;
  return {
    ...Object.fromEntries(Object.entries(rest).filter(([, value]) => value.length)),
    ...(pagina > 1 ? { pagina } : {}),
  };
}

export function toApiParams(filters: Filters): Record<string, string | string[]> {
  const values = (slugs: string[], choices: Choice<string>[]) =>
    choices.filter((choice) => slugs.includes(choice.slug)).map((choice) => choice.value);
  const params: Record<string, string | string[]> = {
    q: filters.buscar,
    brand: filters.marca,
    category: filters.categoria,
    goal: filters.objetivo,
    presentation: values(filters.presentacion, PRESENTATIONS),
    availability: values(filters.disponibilidad, AVAILABILITIES),
    minPrice: filters['precio-min'],
    maxPrice: filters['precio-max'],
    sort: values([filters.orden], SORTS),
    page: filters.pagina > 1 ? String(filters.pagina - 1) : '',
  };
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value.length));
}

/** Con filtros, búsqueda u orden la página es una combinación más: no se indexa. */
export function isFiltered(filters: Filters): boolean {
  return Object.keys(toQueryParams({ ...filters, pagina: 1 })).length > 0;
}
