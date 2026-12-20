import {
  FormArray,
  FormControl,
  NonNullableFormBuilder,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { SectionBackground, SectionType, requiredText, youtubeVideo } from 'shared';
import { Faq, MediaAsset, PageSection } from '../../core/catalog-api';

export const SECTION_NAMES: Record<SectionType, string> = {
  HERO: 'Portada',
  GOALS: 'Objetivos de bienestar',
  BRANDS: 'Marcas',
  BUY_STEPS: 'Cómo comprar',
  STORY: 'Historia',
  BANNER: 'Banner promocional',
  FEATURED: 'Productos destacados',
  SPOTLIGHT: 'Producto protagonista',
  NEWEST: 'Novedades',
  BUNDLES: 'Combos',
  HIGHLIGHTS: 'Características',
  STEPS: 'Paso a paso',
  STATS: 'Cifras',
  FAQ: 'Preguntas frecuentes',
  CONTACT: 'Contacto',
  VIDEO: 'Video de YouTube',
};

export const LIBRARY: Record<SectionType, { hint: string; icon: string }> = {
  GOALS: {
    hint: 'Enlaces al catálogo por objetivo de bienestar.',
    icon: 'M3 5h11v5H3z M18 5h11v5H18z M3 14h11v5H3z M18 14h11v5H18z',
  },
  BRANDS: {
    hint: 'Muestra las marcas publicadas con sus logos y colores.',
    icon: 'M2 4h12v16H2z M18 4h12v16H18z M5 15h6 M21 15h6',
  },
  BUY_STEPS: {
    hint: 'Usa los pasos de compra que editas en Ajustes → Textos.',
    icon: 'M3 6h4v4H3z M3 14h4v4H3z M11 8h18 M11 16h18',
  },
  HERO: {
    hint: 'Presenta la marca con una imagen y un botón.',
    icon: 'M2 3h28v18H2z M5 7h10 M5 10h7 M5 16h6 M17 16l5-6 5 6',
  },
  STORY: {
    hint: 'Combina texto y una foto opcional.',
    icon: 'M2 4h12v16H2z M18 6h12 M18 10h10 M18 14h12 M18 18h6',
  },
  BANNER: {
    hint: 'Anuncia una campaña con acceso al catálogo.',
    icon: 'M2 6h28v12H2z M5 10h11 M5 14h6 M23 12h4 m-2-2 2 2-2 2',
  },
  FEATURED: {
    hint: 'Usa la selección de Destacados o los últimos productos publicados.',
    icon: 'M2 5h8v10H2z M12 5h8v10h-8z M22 5h8v10h-8z M2 19h6 M12 19h6 M22 19h6',
  },
  SPOTLIGHT: {
    hint: 'Presenta un producto con su precio, sus datos y un botón a su ficha.',
    icon: 'M3 3h14v18H3z M21 7h9 M21 11h6 M21 17h8',
  },
  NEWEST: {
    hint: 'Muestra hasta ocho productos recientes.',
    icon: 'M16 2v5 M16 17v5 M6 12h5 M21 12h5 M9 5l4 4 M19 15l4 4 M9 19l4-4 M19 9l4-4',
  },
  BUNDLES: {
    hint: 'Ubica los combos publicados de esta marca.',
    icon: 'M3 8h12v12H3z M17 8h12v12H17z M9 8V4h14v4',
  },
  HIGHLIGHTS: {
    hint: 'Resume lo más importante en puntos con una marca de verificación.',
    icon: 'M3 6l3 3 5-6 M14 7h15 M3 16l3 3 5-6 M14 17h15',
  },
  STEPS: {
    hint: 'Explica un proceso en pasos numerados.',
    icon: 'M2 12h6v6H2z M13 8h6v6h-6z M24 4h6v6h-6z',
  },
  STATS: {
    hint: 'Destaca datos que se puedan comprobar.',
    icon: 'M3 20V12h5v8z M13 20V4h5v16z M23 20V9h5v11z',
  },
  FAQ: {
    hint: 'Responde dudas con preguntas desplegables.',
    icon: 'M3 6h16 M25 6h5 M27.5 3.5v5 M3 12h26 M3 18h16 M25 18h5 M27.5 15.5v5',
  },
  CONTACT: {
    hint: 'Abre el WhatsApp de la tienda o la página de contacto.',
    icon: 'M3 3h26v14H13l-6 5v-5H3z M9 8h14 M9 12h8',
  },
  VIDEO: {
    hint: 'Muestra un video de tu canal. Solo necesitas pegar el enlace.',
    icon: 'M4 4h24v16H4z M13.5 8.5v7l6-3.5z',
  },
};

export const HOME_ONLY: SectionType[] = ['GOALS', 'BRANDS', 'BUY_STEPS'];
export const SINGLE = new Set<SectionType>([...HOME_ONLY, 'HERO', 'FEATURED', 'BUNDLES', 'NEWEST']);
export const OPTIONAL_TITLE = new Set<SectionType>([
  ...HOME_ONLY,
  'FEATURED',
  'SPOTLIGHT',
  'BUNDLES',
  'NEWEST',
  'FAQ',
]);
export const LISTS: Partial<Record<SectionType, { label: string; title: string; body: string }>> = {
  FAQ: { label: 'pregunta', title: 'Pregunta', body: 'Respuesta' },
  STEPS: { label: 'paso', title: 'Título del paso', body: 'Instrucciones' },
  HIGHLIGHTS: { label: 'característica', title: 'Característica', body: 'Descripción' },
  STATS: { label: 'cifra', title: 'Cifra o valor', body: 'Qué representa' },
  SPOTLIGHT: { label: 'dato', title: 'Dato', body: 'Detalle' },
};
/** Listas que pueden quedar vacías. */
export const OPTIONAL_LIST = new Set<SectionType>(['SPOTLIGHT']);

const youtubeLink: ValidatorFn = ({ value }) =>
  !value || youtubeVideo(value) ? null : { youtube: true };

export function newSection(type: SectionType, values: Partial<PageSection> = {}): PageSection {
  return {
    type,
    title: null,
    body: null,
    buttonLabel: null,
    imageAlt: null,
    desktopImage: null,
    items: LISTS[type] && !OPTIONAL_LIST.has(type) ? [{ question: '', answer: '' }] : [],
    enabled: true,
    videoUrl: null,
    ...values,
  };
}

export function itemGroup(fb: NonNullableFormBuilder, item?: Faq) {
  return fb.group({
    question: [item?.question ?? '', [requiredText, Validators.maxLength(200)]],
    answer: [item?.answer ?? '', [requiredText, Validators.maxLength(2000)]],
  });
}

/** Los controles llevan el nombre del campo de la API para recibir sus errores. */
export function sectionGroup(fb: NonNullableFormBuilder, value: PageSection, home = false) {
  const { type } = value;
  const hero = home && type === 'HERO';
  return fb.group({
    type: [type],
    title: [
      value.title ?? '',
      [...(OPTIONAL_TITLE.has(type) ? [] : [requiredText]), Validators.maxLength(hero ? 80 : 120)],
    ],
    body: [
      value.body ?? '',
      [
        ...(type === 'STORY' || hero ? [requiredText] : []),
        Validators.maxLength(hero ? 300 : 4000),
      ],
    ],
    buttonLabel: [value.buttonLabel ?? '', Validators.maxLength(40)],
    imageAlt: [value.imageAlt ?? '', Validators.maxLength(200)],
    desktopImageId: new FormControl<MediaAsset | null>(value.desktopImage),
    mobileImageId: new FormControl<MediaAsset | null>(value.mobileImage ?? null),
    items: new FormArray(value.items.map((item) => itemGroup(fb, item))),
    enabled: [value.enabled],
    videoUrl: [value.videoUrl ?? '', type === 'VIDEO' ? [requiredText, youtubeLink] : []],
    productSlug: [value.productSlug ?? ''],
    background: [(value.background ?? '') as SectionBackground | ''],
    imageRight: [value.imageRight ?? false],
  });
}
export type SectionGroup = ReturnType<typeof sectionGroup>;

/** Lo que hay escrito, con la forma que devuelve la API: sirve para la vista previa y para duplicar. */
export function readSection(group: SectionGroup): PageSection {
  const { desktopImageId, mobileImageId, background, ...section } = group.getRawValue();
  return {
    ...section,
    desktopImage: desktopImageId,
    mobileImage: mobileImageId,
    background: background || null,
  };
}

/** Lo que se envía a la API. */
export function writeSection(group: SectionGroup) {
  const { desktopImageId, mobileImageId, background, ...section } = group.getRawValue();
  return {
    ...section,
    desktopImageId: desktopImageId?.id ?? null,
    mobileImageId: mobileImageId?.id ?? null,
    background: background || null,
  };
}

/** Sustituye las secciones del formulario por las guardadas. */
export function fillSections(
  fb: NonNullableFormBuilder,
  sections: FormArray<SectionGroup>,
  values: PageSection[],
  home = false,
): void {
  sections.clear({ emitEvent: false });
  values.forEach((value) => sections.push(sectionGroup(fb, value, home), { emitEvent: false }));
  sections.updateValueAndValidity();
}
