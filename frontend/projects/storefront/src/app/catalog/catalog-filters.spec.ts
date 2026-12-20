import { convertToParamMap } from '@angular/router';
import { isFiltered, parseFilters, toApiParams, toQueryParams } from './catalog-filters';

const parse = (params: Record<string, string | string[]>) =>
  parseFilters(convertToParamMap(params));

describe('filtros del catálogo', () => {
  it('traduce la dirección compartida a la API', () => {
    const filters = parse({
      buscar: ' té verde ',
      marca: ['una', 'otra'],
      presentacion: ['capsulas', 'polvo'],
      disponibilidad: 'a-pedido',
      'precio-min': '50,5',
      orden: 'precio-menor',
      pagina: '3',
    });
    expect(toApiParams(filters)).toEqual({
      q: 'té verde',
      brand: ['una', 'otra'],
      presentation: ['CAPSULES', 'POWDER'],
      availability: ['ON_REQUEST'],
      minPrice: '50.5',
      sort: ['PRICE_ASC'],
      page: '2',
    });
    expect(parse(toQueryParams(filters) as never)).toEqual(filters);
  });

  it('ignora lo que no entiende en lugar de fallar', () => {
    const filters = parse({
      marca: ['<script>', 'buena', 'buena'],
      presentacion: 'tabletas',
      'precio-max': '1e999',
      orden: 'DROP',
      pagina: '-4',
      buscar: 'x'.repeat(300),
    });
    expect(toApiParams(filters)).toEqual({ brand: ['buena'], q: 'x'.repeat(100) });
  });

  it('solo la lista completa se indexa, en todas sus páginas', () => {
    expect(isFiltered(parse({}))).toBe(false);
    expect(isFiltered(parse({ pagina: '2' }))).toBe(false);
    expect(isFiltered(parse({ marca: 'una' }))).toBe(true);
    expect(isFiltered(parse({ orden: 'nombre' }))).toBe(true);
  });
});
