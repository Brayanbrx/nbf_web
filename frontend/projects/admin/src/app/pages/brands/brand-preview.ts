import { Component, computed, input } from '@angular/core';
import { Picture, themeVariables } from 'shared';
import { BrandSection, MediaAsset, ThemeValues } from '../../core/catalog-api';

/** Resumen de la página de la marca, con los mismos colores calculados y la misma letra que la tienda. */
@Component({
  selector: 'spa-brand-preview',
  imports: [Picture],
  host: { class: 'block' },
  template: `
    <section
      aria-label="Vista previa"
      class="overflow-hidden border border-ink/20 bg-surface font-sans text-ink"
      [style]="variables()"
    >
      <div class="flex min-h-16 items-center gap-3 border-b-4 border-primary px-4 py-2">
        @if (logo()?.image; as image) {
          <sps-picture imageClass="max-h-12 w-auto" sizes="12rem" [image]="image" [alt]="name()" />
        } @else {
          <span class="text-lg font-bold text-primary">{{ name() }}</span>
        }
      </div>
      <div class="space-y-6 p-4">
        @for (section of visible(); track $index) {
          <div class="space-y-2">
            @if (section.desktopImage?.image ?? section.mobileImage?.image; as image) {
              <sps-picture
                imageClass="h-auto w-full"
                sizes="30rem"
                class="overflow-hidden rounded-brand"
                [image]="image"
                [alt]="section.imageAlt ?? ''"
              />
            }
            @if (section.title) {
              <p class="text-xl font-bold text-primary">
                {{ section.title }}
              </p>
            }
            @if (section.body) {
              <p class="text-sm whitespace-pre-line">{{ section.body }}</p>
            }
            @if (section.type === 'HERO') {
              <span
                class="inline-block rounded-brand bg-primary px-4 py-2 text-sm font-medium text-on-primary"
                >{{ section.buttonLabel || 'Ver productos' }}</span
              >
            }
            @if (section.type === 'FEATURED') {
              <div class="grid grid-cols-3 gap-2" aria-hidden="true">
                @for (slot of [1, 2, 3]; track slot) {
                  <span class="h-20 rounded-brand border-2 border-secondary"></span>
                }
              </div>
            }
            @for (item of section.items; track $index) {
              <div class="border-l-4 border-accent pl-3 text-sm">
                <p class="font-medium">{{ item.question }}</p>
                <p>{{ item.answer }}</p>
              </div>
            }
          </div>
        } @empty {
          <p class="text-sm">Esta marca todavía no tiene secciones visibles.</p>
        }
      </div>
    </section>
  `,
})
export class BrandPreview {
  readonly name = input.required<string>();
  readonly logo = input<MediaAsset | null>(null);
  readonly theme = input.required<ThemeValues>();
  readonly sections = input.required<BrandSection[]>();

  protected readonly variables = computed(() => themeVariables(this.theme()));
  protected readonly visible = computed(() => this.sections().filter((section) => section.enabled));
}
