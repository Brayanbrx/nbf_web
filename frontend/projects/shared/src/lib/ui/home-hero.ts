import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Picture } from './picture';
import { formatBs } from '../money';
import { LandingProduct, LandingSection } from '../brand-sections';

/**
 * El círculo partido del logo abraza un producto destacado. Al abrir la página, los dos arcos giran hasta
 * encontrarse: es la única animación que no responde a una acción.
 */
@Component({
  selector: 'sp-home-hero',
  imports: [Picture, RouterLink],
  host: { class: 'block' },
  template: `
    <div
      class="wrap grid grid-cols-[minmax(0,1fr)] items-center gap-8 py-10 @[40rem]:py-14 @[64rem]:grid-cols-[1.15fr_1fr] @[64rem]:py-16"
    >
      <div>
        <h1
          class="text-display text-[clamp(2.5rem,1.35rem+5.1cqi,5rem)] font-extrabold text-balance text-primary"
        >
          {{ block().title }}
        </h1>
        <p class="mt-6 max-w-lg text-lg text-ink-muted @[40rem]:text-xl">
          {{ block().body }}
        </p>
        <p class="mt-8 flex flex-wrap gap-3">
          <a
            [routerLink]="preview() ? null : '/productos'"
            class="btn btn-primary @[40rem]:px-7 @[40rem]:py-3 @[40rem]:text-lg"
            >{{ block().buttonLabel || 'Ver productos' }}</a
          >
          <a
            [routerLink]="preview() ? null : '/como-comprar'"
            class="btn btn-secondary @[40rem]:px-7 @[40rem]:py-3 @[40rem]:text-lg"
            >Cómo comprar</a
          >
        </p>
      </div>

      <div class="relative mx-auto w-full max-w-[21rem] @[40rem]:max-w-[28rem] @[64rem]:max-w-none">
        <div class="relative aspect-square">
          @if (product()?.image; as image) {
            <div class="absolute inset-[11%] rounded-full bg-primary-soft">
              <sps-picture
                class="absolute inset-[9%]"
                imageClass="size-full object-contain mix-blend-multiply"
                sizes="(min-width: 64rem) 24rem, 60vw"
                [image]="image"
                [alt]="product()!.imageAlt"
                [eager]="true"
              />
            </div>
          } @else {
            <img
              src="/brand/isotipo.svg"
              alt=""
              width="516"
              height="516"
              class="absolute inset-0 size-full"
            />
          }
          @if (product()?.image) {
            <svg viewBox="25 68 450 450" class="absolute inset-0 size-full" aria-hidden="true">
              <path
                class="sp-arc-blue"
                fill="var(--sp-color-primary)"
                d="M135.6 114.3C135.2 119.4 134.7 124.5 134.3 129.7C126.9 136.7 119.7 143.8 113.2 151.6C101.2 166.4 91.6 182.8 84.1 200.2C56.1 264.8 63.9 336.6 101.9 395.4C110.2 408.2 120 420.3 131 430.9C135 434.7 144.8 441.8 147.4 445.5C149 447.7 153.6 459.1 155.2 462.4C133.1 450.1 113 435.4 96.1 416.4C30.8 343.1 29.4 227.9 92.1 152.5C104.7 137.4 119.4 125.3 135.6 114.3Z"
              />
              <path
                class="sp-arc-green"
                fill="var(--sp-color-secondary)"
                d="M228.3 477.5C228.8 473.6 229.4 469.7 229.9 465.9C252.3 468.4 272.4 469 294.8 464.4C398.1 443.3 465.7 338.3 445.1 235.5C439.5 207.2 428.3 179.8 411.3 156.4C408.4 152.4 405.3 148.5 402 144.7C399.5 141.7 396.2 139 394.1 135.7C390.9 130.7 388.5 123.6 386 118.1C403.2 131.2 418.9 145.7 431.4 163.5C491.3 248.5 476.8 365.8 401.3 436.3C375.7 460.2 343.1 477.9 308.3 483.4C281.3 487.6 254.7 482.9 228.3 477.5Z"
              />
            </svg>
          }
        </div>
        @if (product(); as product) {
          <p class="-mt-4 text-center @[40rem]:-mt-6">
            <a
              [routerLink]="preview() ? null : ['/productos', product.slug]"
              class="inline-flex min-h-11 flex-wrap items-center justify-center gap-x-3 after:absolute after:inset-0 hover:underline"
            >
              <span class="font-semibold">{{ product.name }}</span>
              <span class="font-bold text-primary">{{ bs(product.price) }}</span>
            </a>
          </p>
        }
      </div>
    </div>
  `,
})
export class HomeHero {
  readonly block = input.required<LandingSection>();
  readonly preview = input(false);
  readonly product = input.required<LandingProduct | null>();
  protected readonly bs = formatBs;
}
