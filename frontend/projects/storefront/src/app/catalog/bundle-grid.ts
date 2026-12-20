import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Picture } from 'shared';
import { AvailabilityLabel } from './availability-label';
import { BundlePrice } from './bundle-price';
import { Bundle } from './catalog-api';

/** Combos: a diferencia de un producto, cada uno enseña lo que lleva. */
@Component({
  selector: 'sp-bundle-grid',
  imports: [AvailabilityLabel, BundlePrice, Picture, RouterLink],
  host: { class: 'block' },
  template: `
    <ul class="grid gap-x-8 gap-y-10 lg:grid-cols-2">
      @for (bundle of bundles(); track bundle.slug; let index = $index) {
        <li class="group relative grid content-start gap-x-6 gap-y-4 sm:grid-cols-[13rem_1fr]">
          <div
            class="relative aspect-4/3 rounded-brand bg-white ring-1 ring-ink/10 group-hover:ring-primary/40 sm:aspect-square"
          >
            @if (bundle.images[0]; as photo) {
              <sps-picture
                class="absolute inset-3"
                imageClass="size-full object-contain"
                sizes="(min-width: 40rem) 13rem, 92vw"
                [class.opacity-60]="bundle.availability === 'OUT_OF_STOCK'"
                [image]="photo.image"
                [alt]="photo.alt"
                [eager]="index < eager()"
              />
            }
          </div>
          <div class="min-w-0">
            <h3 class="text-xl font-semibold break-words">
              <a
                [routerLink]="['/combos', bundle.slug]"
                class="after:absolute after:inset-0 group-hover:text-primary group-hover:underline"
                >{{ bundle.name }}</a
              >
            </h3>
            <ul class="mt-2 space-y-1">
              @for (item of bundle.items; track item.slug) {
                <li class="break-words">
                  {{ item.quantity }} × {{ item.name }}
                  <span class="text-sm text-ink-muted">({{ item.brand.name }})</span>
                </li>
              }
            </ul>
            <sp-bundle-price class="mt-4" [bundle]="bundle" />
            <sp-availability [value]="bundle.availability" />
          </div>
        </li>
      }
    </ul>
  `,
})
export class BundleGrid {
  readonly bundles = input.required<Bundle[]>();
  /** Cuántas fotos se ven sin desplazar: esas se cargan de inmediato. */
  readonly eager = input(0);
}
