import { Component, computed, input, linkedSignal } from '@angular/core';
import { Picture } from 'shared';
import { Photo } from './catalog-api';

/** Foto grande y miniaturas de una ficha. */
@Component({
  selector: 'sp-photo-gallery',
  imports: [Picture],
  host: { class: 'block min-w-0' },
  template: `
    <section aria-label="Fotos">
      @if (current(); as photo) {
        <div class="relative aspect-square rounded-brand bg-white ring-1 ring-ink/10">
          <sps-picture
            class="absolute inset-4"
            imageClass="size-full object-contain"
            sizes="(min-width: 64rem) 38rem, 92vw"
            [image]="photo.image"
            [alt]="photo.alt"
            [eager]="true"
          />
        </div>
      }
      @if (photos().length > 1) {
        <ul class="mt-3 flex flex-wrap gap-2">
          @for (item of photos(); track $index; let index = $index) {
            <li>
              <button
                type="button"
                class="relative size-16 cursor-pointer rounded-brand bg-white ring-1 ring-ink/20 aria-pressed:ring-2 aria-pressed:ring-primary"
                [attr.aria-pressed]="index === selected()"
                [attr.aria-label]="'Ver foto ' + (index + 1) + ' de ' + photos().length"
                (click)="selected.set(index)"
              >
                <sps-picture
                  class="absolute inset-1"
                  imageClass="size-full object-contain"
                  sizes="4rem"
                  alt=""
                  [image]="item.image"
                />
              </button>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class PhotoGallery {
  readonly photos = input.required<Photo[]>();
  /** Al pasar a otra ficha se vuelve a su foto principal. */
  protected readonly selected = linkedSignal({ source: this.photos, computation: () => 0 });
  protected readonly current = computed(() => this.photos()[this.selected()]);
}
