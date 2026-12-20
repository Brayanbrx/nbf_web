import { httpResource } from '@angular/common/http';
import { Component, computed, input, viewChild } from '@angular/core';
import {
  BrandColors,
  LandingBlock,
  LandingSection,
  Picture,
  formatBs,
  themeVariables,
} from 'shared';
import { PageSection } from '../../core/catalog-api';
import { Product } from '../../core/product-api';
import { PagePreview } from '../../layout/sections/page-preview';

const PUBLIC = '/api/v1/public';

/** La página de un producto con los colores de su marca, sin la parte de compra. */
@Component({
  selector: 'spa-product-preview',
  imports: [LandingBlock, PagePreview, Picture],
  host: { class: 'block min-w-0' },
  template: `
    <spa-page-preview>
      <ng-template let-mobile>
        @if (product().brand.status !== 'PUBLISHED') {
          <p class="p-3 text-sm">Los colores de la marca se verán cuando esté publicada.</p>
        }
        <section
          aria-label="Página del producto"
          class="mx-auto bg-surface font-sans text-ink [overflow-wrap:anywhere]"
          [style.max-width.px]="mobile ? 390 : null"
          [style]="variables()"
        >
          <div class="flex items-center gap-4 p-4">
            @if (product().images[0]; as photo) {
              <sps-picture
                class="w-28 shrink-0 rounded-brand bg-white p-2 ring-1 ring-ink/10"
                imageClass="aspect-square w-full object-contain"
                sizes="7rem"
                alt=""
                [image]="photo.image.image!"
              />
            }
            <div class="min-w-0">
              <p class="text-xl font-bold">{{ product().name }}</p>
              @if (summary()) {
                <p class="mt-1">{{ summary() }}</p>
              }
              @if (product().price; as price) {
                <p class="mt-2 text-lg font-bold text-primary">{{ bs(price) }}</p>
              }
            </div>
          </div>
          @for (section of visible(); track $index) {
            @if (section.type === 'FAQ') {
              <p class="border-y border-dashed border-ink/25 p-4 text-sm text-ink-muted">
                Aquí van los ingredientes, el modo de uso y las advertencias de la pestaña Datos.
              </p>
            }
            <sps-landing-block
              [block]="section"
              [name]="product().name"
              [slug]="product().brand.slug"
              [preview]="true"
              [mobile]="mobile"
              [contact]="contact()"
            />
          }
        </section>
      </ng-template>
    </spa-page-preview>
  `,
})
export class ProductPreview {
  readonly product = input.required<Product>();
  readonly summary = input.required<string>();
  readonly sections = input.required<PageSection[]>();

  protected readonly bs = formatBs;
  private readonly frame = viewChild.required(PagePreview);
  private readonly brandSlug = computed(() => {
    const { brand } = this.product();
    return brand.status === 'PUBLISHED' ? brand.slug : undefined;
  });
  private readonly brand = httpResource<{ theme: BrandColors }>(() => {
    const slug = this.brandSlug();
    return slug ? `${PUBLIC}/brands/${encodeURIComponent(slug)}` : undefined;
  });
  protected readonly variables = computed(() =>
    this.brand.hasValue() ? themeVariables(this.brand.value().theme) : null,
  );
  private readonly settings = httpResource<{ whatsapp: string | null }>(() => `${PUBLIC}/settings`);
  protected readonly contact = computed(() =>
    this.settings.hasValue() ? this.settings.value().whatsapp : null,
  );
  protected readonly visible = computed((): LandingSection[] =>
    this.sections()
      .filter((section) => section.enabled)
      .map((section) => ({
        ...section,
        desktopImage: section.desktopImage?.image ?? null,
        mobileImage: null,
      })),
  );

  expand(): void {
    this.frame().expand();
  }
}
