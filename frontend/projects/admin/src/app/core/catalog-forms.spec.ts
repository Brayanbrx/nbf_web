import { FormControl } from '@angular/forms';
import { RATE_VALIDATORS, formatRate, moved, slugify, toApiRate } from './catalog-forms';

describe('formularios del catálogo', () => {
  it('propone direcciones sin tildes, espacios ni símbolos', () => {
    expect(slugify('  Bebidas & Energía ¡Ñandú!  ')).toBe('bebidas-energia-nandu');
    expect(slugify('***')).toBe('');
    expect(slugify('a'.repeat(79) + ' b')).toBe('a'.repeat(79));
  });

  it('acepta el tipo de cambio con coma o punto y rechaza lo demás', () => {
    const valid = (value: string) => new FormControl(value, RATE_VALIDATORS).valid;
    expect(['9,80', '9.8', '0,5', '6.9612', '10'].map(valid)).not.toContain(false);
    expect(['0', '0,00', '-1', '9,12345', '1.000,5', 'nueve', ''].map(valid)).not.toContain(true);
    expect(toApiRate(' 9,80 ')).toBe('9.80');
  });

  it('muestra el tipo de cambio con dos decimales como mínimo', () => {
    expect(['9.8000', '6.9612', '10.0000', '12'].map(formatRate)).toEqual([
      '9,80',
      '6,9612',
      '10,00',
      '12,00',
    ]);
  });

  it('mueve un elemento sin tocar la lista original', () => {
    const list = ['a', 'b', 'c'];
    expect(moved(list, 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moved(list, 0, 1)).toEqual(['b', 'a', 'c']);
    expect(list).toEqual(['a', 'b', 'c']);
  });
});
