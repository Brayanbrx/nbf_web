import { Component, computed, input } from '@angular/core';

export interface ImageSource {
  type: string;
  width: number;
  height: number;
  url: string;
}

/** Imagen publicada por la API, con todas sus variantes. */
export interface MediaImage {
  width: number;
  height: number;
  sources: ImageSource[];
}

/** El navegador usa el primer formato que entiende: del más ligero al más compatible. */
const PREFERENCE = ['image/avif', 'image/webp', 'image/png'];

/** La variante mayor del formato más compatible. */
export function fallbackUrl({ sources }: MediaImage): string {
  const type = [...PREFERENCE].reverse().find((t) => sources.some((s) => s.type === t));
  return sources
    .filter((source) => source.type === type)
    .reduce((largest, source) => (source.width > largest.width ? source : largest)).url;
}

const formats = ({ sources }: MediaImage) =>
  PREFERENCE.map((type) => ({
    type,
    srcset: sources
      .filter((source) => source.type === type)
      .map((source) => `${source.url} ${source.width}w`)
      .join(', '),
  })).filter((format) => format.srcset);

/** Elige formato y tamaño según el navegador, y reserva el espacio para que la página no salte. */
@Component({
  selector: 'sps-picture',
  host: { class: 'block' },
  template: `
    <picture class="contents">
      @for (format of narrowFormats(); track format.type) {
        <source
          media="(max-width: 47.99rem)"
          [type]="format.type"
          [attr.srcset]="format.srcset"
          [attr.sizes]="sizes()"
          [attr.width]="narrow()!.width"
          [attr.height]="narrow()!.height"
        />
      }
      @for (format of formats(); track format.type) {
        <source [type]="format.type" [attr.srcset]="format.srcset" [attr.sizes]="sizes()" />
      }
      <img
        [src]="fallback()"
        [alt]="alt()"
        [width]="image().width"
        [height]="image().height"
        [attr.loading]="eager() ? 'eager' : 'lazy'"
        decoding="async"
        [class]="imageClass()"
      />
    </picture>
  `,
})
export class Picture {
  readonly image = input.required<MediaImage>();
  /** Otra imagen para pantallas angostas (menos de 48rem). */
  readonly narrow = input<MediaImage | null>(null);
  readonly alt = input.required<string>();
  /** Ancho con el que se muestra, para no descargar una variante mayor de la necesaria. */
  readonly sizes = input('100vw');
  readonly eager = input(false);
  readonly imageClass = input('h-auto max-w-full');

  protected readonly formats = computed(() => formats(this.image()));
  protected readonly narrowFormats = computed(() => {
    const image = this.narrow();
    return image ? formats(image) : [];
  });
  protected readonly fallback = computed(() => fallbackUrl(this.image()));
}
