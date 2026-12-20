import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Picture, themeVariables } from 'shared';
import { BrandSummary } from '../../catalog/catalog-api';

/** Entrada a una marca, pintada con sus propios colores y su letra. */
@Component({
  selector: 'sp-brand-door',
  imports: [Picture, RouterLink],
  host: { class: 'block font-sans', '[style]': 'variables()' },
  template: `
    <div
      class="group relative flex h-full min-h-64 flex-col justify-between gap-10 overflow-hidden rounded-brand bg-primary p-6 text-on-primary sm:min-h-80 sm:p-8"
    >
      <span
        class="absolute -top-24 -right-20 size-60 rounded-full border-[2rem] sm:-top-20 sm:-right-16 sm:size-72 sm:border-[2.5rem] border-accent transition-transform duration-500 group-hover:scale-110 motion-reduce:transition-none"
        aria-hidden="true"
      ></span>
      @if (brand().logo; as logo) {
        <span class="relative self-start rounded-brand bg-white px-4 py-3">
          <sps-picture
            imageClass="h-9 w-auto max-w-40 object-contain"
            sizes="10rem"
            alt=""
            [image]="logo"
          />
        </span>
      }
      <div class="relative max-w-md">
        <h3 class="text-headline font-bold">
          <a
            [routerLink]="['/marcas', brand().slug]"
            class="outline-current after:absolute after:-inset-96 group-hover:underline"
            >{{ brand().name }}</a
          >
        </h3>
        @if (brand().tagline) {
          <p class="mt-2 text-lg">{{ brand().tagline }}</p>
        }
      </div>
    </div>
  `,
})
export class BrandDoor {
  readonly brand = input.required<BrandSummary>();
  protected readonly variables = computed(() => themeVariables(this.brand().theme));
}
