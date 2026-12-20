import { formatBs } from './money';

describe('formatBs', () => {
  it('usa coma decimal, dos decimales y punto de miles', () => {
    expect(
      ['0.05', '150.00', '1234.5', '9999999.99', '10'].map((amount) => formatBs(amount)),
    ).toEqual(['Bs 0,05', 'Bs 150,00', 'Bs 1.234,50', 'Bs 9.999.999,99', 'Bs 10,00']);
  });
});
