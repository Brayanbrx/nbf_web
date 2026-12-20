export type BrandFont = 'SANS' | 'SERIF' | 'ROUNDED';
export type BrandRadius = 'NONE' | 'SMALL' | 'MEDIUM' | 'LARGE';

/** Aspecto de una marca tal como se elige en el panel. Colores en #rrggbb. */
export interface BrandColors {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  font: BrandFont;
  radius: BrandRadius;
}

const FONTS: Record<BrandFont, string> = {
  SANS: "'Archivo', system-ui, 'Segoe UI', Roboto, Arial, sans-serif",
  SERIF: "'Literata', Georgia, Cambria, 'Times New Roman', serif",
  ROUNDED: "'Nunito', ui-rounded, system-ui, 'Segoe UI', sans-serif",
};
const RADII: Record<BrandRadius, string> = {
  NONE: '0rem',
  SMALL: '0.25rem',
  MEDIUM: '0.75rem',
  LARGE: '1.5rem',
};

const WHITE = '#ffffff';
const BLACK = '#000000';
const DARK_TEXT = '#1a2433';
/** WCAG AA para texto normal. */
const AA = 4.5;

/** En el inicio también se puede conservar la letra institucional. */
export type HomeTheme = Omit<BrandColors, 'font'> & { font: BrandFont | 'FIGTREE' };

export const HOME_THEME: HomeTheme = {
  primaryColor: '#0053a6',
  secondaryColor: '#27a22c',
  accentColor: '#27a22c',
  backgroundColor: '#ffffff',
  textColor: '#1a2433',
  font: 'FIGTREE',
  radius: 'MEDIUM',
};

export function homeVariables(theme: HomeTheme | null): Record<string, string> {
  if (!theme) return {};
  const readable = (color: string) => (color.toLowerCase() === '#27a22c' ? '#1b7f20' : color);
  const vars = themeVariables({
    ...theme,
    primaryColor: readable(theme.primaryColor),
    textColor: readable(theme.textColor),
  });
  if (
    theme.primaryColor.toLowerCase() === HOME_THEME.primaryColor &&
    theme.secondaryColor.toLowerCase() === HOME_THEME.secondaryColor &&
    theme.backgroundColor.toLowerCase() === HOME_THEME.backgroundColor &&
    theme.textColor.toLowerCase() === HOME_THEME.textColor
  ) {
    return {
      '--sp-font-sans': vars['--sp-font-sans'],
      '--sp-radius': vars['--sp-radius'],
      '--sp-color-accent': theme.accentColor,
    };
  }
  return vars;
}

/** Los demás tonos se calculan a partir de los cinco colores elegidos en el panel. */
export function themeVariables(theme: HomeTheme): Record<string, string> {
  const { primaryColor: primary, secondaryColor: secondary, backgroundColor: background } = theme;
  const text = theme.textColor;
  const surfaceAlt = mix(background, text, 0.04);
  const dark = luminance(background) < 0.18;
  return {
    '--sp-color-primary': primary,
    '--sp-color-primary-strong': mix(primary, luminance(primary) < 0.03 ? WHITE : BLACK, 0.2),
    '--sp-color-primary-soft': mix(background, primary, 0.08),
    '--sp-color-on-primary': onColor(primary),
    '--sp-color-deep': shade(primary, BLACK, (color) => contrast(color, WHITE) >= 7),
    '--sp-color-accent': theme.accentColor,
    '--sp-color-secondary': secondary,
    '--sp-color-secondary-strong': shade(secondary, text, (c) => contrast(c, background) >= AA),
    '--sp-color-secondary-soft': mix(background, secondary, 0.12),
    '--sp-color-text': text,
    '--sp-color-text-muted': shade(
      mix(text, background, 0.32),
      text,
      (color) => contrast(color, surfaceAlt) >= AA,
    ),
    '--sp-color-surface': background,
    '--sp-color-surface-alt': surfaceAlt,
    '--sp-color-success': dark ? '#7fdc86' : '#1b7f20',
    '--sp-color-danger': dark ? '#ffa99f' : '#b42318',
    '--sp-color-warning': dark ? '#ffc078' : '#b54708',
    '--sp-radius': RADII[theme.radius],
    '--sp-font-sans':
      theme.font === 'FIGTREE' ? "'Figtree', system-ui, sans-serif" : FONTS[theme.font],
  };
}

/** Blanco si se lee bien; si no, el que más contraste dé. */
function onColor(color: string): string {
  const white = contrast(WHITE, color);
  return white >= AA || white >= contrast(DARK_TEXT, color) ? WHITE : DARK_TEXT;
}

/** Acerca el color a `target`, lo mínimo para cumplir la condición. */
function shade(color: string, target: string, enough: (color: string) => boolean): string {
  for (let weight = 0; weight < 1; weight += 0.05) {
    const candidate = mix(color, target, weight);
    if (enough(candidate)) {
      return candidate;
    }
  }
  return target;
}

const channels = (color: string): number[] =>
  [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));

function mix(color: string, other: string, weight: number): string {
  const second = channels(other);
  return (
    '#' +
    channels(color)
      .map((value, index) => Math.round(value + (second[index] - value) * weight))
      .map((value) => value.toString(16).padStart(2, '0'))
      .join('')
  );
}

function luminance(color: string): number {
  const [red, green, blue] = channels(color).map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** Contraste de WCAG 2, de 1 a 21. */
export function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}
