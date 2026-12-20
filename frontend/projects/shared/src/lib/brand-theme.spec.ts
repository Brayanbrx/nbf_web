import { BrandColors, HOME_THEME, contrast, homeVariables, themeVariables } from './brand-theme';

const THEME: BrandColors = {
  primaryColor: '#7a1f3d',
  secondaryColor: '#d98c2b',
  accentColor: '#f2c14e',
  backgroundColor: '#fffaf5',
  textColor: '#2a1a1f',
  font: 'SERIF',
  radius: 'LARGE',
};

describe('themeVariables', () => {
  it('conserva la identidad institucional y reserva el verde del logo para acentos', () => {
    expect(homeVariables(null)).toEqual({});
    expect(homeVariables(HOME_THEME)['--sp-font-sans']).toContain('Figtree');
    const vars = homeVariables({ ...HOME_THEME, primaryColor: '#27A22C', textColor: '#27a22c' });
    expect(vars['--sp-color-primary']).toBe('#1b7f20');
    expect(vars['--sp-color-text']).toBe('#1b7f20');
    expect(vars['--sp-color-accent']).toBe('#27a22c');
  });

  it('conserva los colores elegidos y traduce la letra y las esquinas', () => {
    const variables = themeVariables(THEME);
    expect(variables['--sp-color-primary']).toBe('#7a1f3d');
    expect(variables['--sp-color-surface']).toBe('#fffaf5');
    expect(variables['--sp-font-sans']).toContain('Literata');
    expect(variables['--sp-radius']).toBe('1.5rem');
  });

  it.each([
    ['oscuro', { ...THEME, backgroundColor: '#14110f', textColor: '#f5efe8' }],
    ['claro', THEME],
    ['principal muy claro', { ...THEME, primaryColor: '#f7d046' }],
    ['principal negro', { ...THEME, primaryColor: '#000000' }],
  ])('los tonos calculados se leen con un tema %s', (_, theme) => {
    const v = themeVariables(theme);
    expect(contrast(v['--sp-color-on-primary'], v['--sp-color-primary'])).toBeGreaterThan(4.5);
    expect(contrast('#ffffff', v['--sp-color-deep'])).toBeGreaterThanOrEqual(7);
    for (const token of ['text-muted', 'secondary-strong', 'success', 'danger', 'warning']) {
      expect(
        contrast(v[`--sp-color-${token}`], v['--sp-color-surface']),
        token,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('calcula el contraste como WCAG', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#0053a6', '#ffffff')).toBeCloseTo(7.53, 1);
  });
});
