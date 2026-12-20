import { FormControl } from '@angular/forms';
import { PRICE_VALIDATORS, previewInBs, toApiPrice } from './price';

describe('precios del panel', () => {
  it('acepta coma o punto y rechaza ceros, signos, miles y más de dos decimales', () => {
    const valid = (value: string) => new FormControl(value, PRICE_VALIDATORS).valid;
    expect(['12,35', '12.3', '0,01', ' 150 ', '9999999,99'].map(valid)).not.toContain(false);
    expect(['', '0', '0,00', '-1', '1,234', '1.234,50', '12345678', 'x'].map(valid)).not.toContain(
      true,
    );
    expect(toApiPrice(' 12,35 ')).toBe('12.35');
  });

  it('calcula los bolivianos igual que el servidor', () => {
    // Los mismos casos que ProductPricingTest en la API.
    expect(previewInBs('12,35', '9.8000')).toBe('Bs 121,03');
    expect(previewInBs('0.50', '0.0500')).toBe('Bs 0,03');
    expect(previewInBs('1', '0.1250')).toBe('Bs 0,13');
    expect(previewInBs('1', '0.1249')).toBe('Bs 0,12');
    expect(previewInBs('9999999.99', '1.0000')).toBe('Bs 9.999.999,99');
  });

  it('no muestra nada mientras el precio no es válido', () => {
    expect(['', 'abc', '1,234', '-1'].map((text) => previewInBs(text, '9.8000'))).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
});
