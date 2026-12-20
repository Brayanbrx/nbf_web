import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Picture, formatBs } from 'shared';
import { AvailabilityLabel } from './availability-label';
import { ProductCard } from './catalog-api';

@Component({
  selector: 'sp-product-grid',
  imports: [RouterLink, Picture, AvailabilityLabel],
  host: { class: 'block' },
  template: `
    <ul
      class="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 md:grid-cols-3"
      [class.xl:grid-cols-4]="!fill() || products().length !== 3"
    >
      @for (product of products(); track product.slug; let index = $index) {
        <li class="group relative flex flex-col">
          <div
            class="relative aspect-square rounded-brand bg-white ring-1 ring-ink/10 group-hover:ring-primary/40"
          >
            @if (product.image; as image) {
              <sps-picture
                class="absolute inset-3"
                imageClass="size-full object-contain"
                sizes="(min-width: 80rem) 16rem, (min-width: 48rem) 30vw, 45vw"
                [class.opacity-60]="product.availability === 'OUT_OF_STOCK'"
                [image]="image"
                [alt]="product.imageAlt"
                [eager]="index < eager()"
              />
            }
          </div>
          <p class="mt-3 text-sm text-ink-muted">{{ product.brand.name }}</p>
          <h3 class="font-semibold break-words">
            <a
              [routerLink]="['/productos', product.slug]"
              class="after:absolute after:inset-0 group-hover:text-primary group-hover:underline"
              >{{ product.name }}</a
            >
          </h3>
          @if (product.netContent) {
            <p class="text-sm text-ink-muted">{{ product.netContent }}</p>
          }
          <p class="mt-auto pt-2 text-lg font-bold">{{ bs(product.price) }}</p>
          <sp-availability [value]="product.availability" />
        </li>
      }
    </ul>
  `,
})
export class ProductGrid {
  readonly products = input.required<ProductCard[]>();
  /** Cuántas fotos se ven sin desplazar: esas se cargan de inmediato. */
  readonly eager = input(0);
  /** Con tres productos, ocupan toda la fila en vez de dejar un hueco. */
  readonly fill = input(false);
  protected readonly bs = formatBs;
}
