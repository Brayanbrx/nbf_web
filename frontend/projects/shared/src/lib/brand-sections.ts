import { MediaImage } from './ui/picture';

export type SectionType =
  | 'GOALS'
  | 'BRANDS'
  | 'BUY_STEPS'
  | 'HERO'
  | 'STORY'
  | 'FEATURED'
  | 'FAQ'
  | 'BANNER'
  | 'HIGHLIGHTS'
  | 'STEPS'
  | 'STATS'
  | 'CONTACT'
  | 'BUNDLES'
  | 'SPOTLIGHT'
  | 'NEWEST'
  | 'VIDEO';

export type SectionBackground = 'PLAIN' | 'SOFT' | 'BRAND';

export interface LandingSection {
  type: SectionType;
  title: string | null;
  body: string | null;
  buttonLabel: string | null;
  imageAlt: string | null;
  desktopImage: MediaImage | null;
  mobileImage?: MediaImage | null;
  items: { question: string; answer: string }[];
  /** Enlace canónico de YouTube. Solo en «Video». */
  videoUrl?: string | null;
  /** Producto elegido en «Producto protagonista». Sin él, el primer destacado. */
  productSlug?: string | null;
  /** Sin valor, el fondo propio de cada tipo. */
  background?: SectionBackground | null;
  imageRight?: boolean;
}

export interface LandingProduct {
  name: string;
  slug: string;
  price: string;
  netContent?: string | null;
  image: MediaImage | null;
  imageAlt: string;
}

export const BRAND_PRODUCTS = 8;

/** El panel y la tienda completan solo los bloques que nunca se configuraron. */
export function landingSections(brand: {
  name: string;
  tagline: string | null;
  description: string | null;
  sections: LandingSection[];
  hiddenTypes?: SectionType[];
}): LandingSection[] {
  const result = [...brand.sections];
  const missing = (type: SectionType) =>
    !brand.hiddenTypes?.includes(type) && !result.some((s) => s.type === type);
  const block = (
    type: SectionType,
    title: string | null = null,
    body: string | null = null,
  ): LandingSection => ({
    type,
    title,
    body,
    buttonLabel: null,
    imageAlt: null,
    desktopImage: null,
    mobileImage: null,
    items: [],
  });
  if (missing('HERO')) result.unshift(block('HERO', brand.name, brand.tagline));
  if (missing('STORY') && brand.description) {
    result.splice(
      result.findIndex((s) => s.type === 'HERO') + 1,
      0,
      block('STORY', 'Sobre ' + brand.name, brand.description),
    );
  }
  if (missing('FEATURED')) result.push(block('FEATURED'));
  if (missing('BUNDLES')) {
    const featured = result.findIndex((s) => s.type === 'FEATURED');
    result.splice(featured < 0 ? result.length : featured + 1, 0, block('BUNDLES'));
  }
  return result;
}
