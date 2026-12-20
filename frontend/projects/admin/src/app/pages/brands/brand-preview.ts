import { httpResource } from '@angular/common/http';
import { Component, computed, input, viewChild } from '@angular/core';
import {
  BRAND_PRODUCTS,
  LandingBlock,
  LandingProduct,
  MediaImage,
  Picture,
  formatBs,
  landingSections,
  themeVariables,
} from 'shared';
import { Brand, PageSection, ThemeValues } from '../../core/catalog-api';
import { PagePreview } from '../../layout/sections/page-preview';

interface PreviewBundle {
  name: string;
  slug: string;
  price: string;
  images: { image: MediaImage; alt: string }[];
}
const PUBLIC = '/api/v1/public';

@Component({
  selector: 'spa-brand-preview',
  imports: [Picture, LandingBlock, PagePreview],
  host: { class: 'block min-w-0' },
  template: `
    <spa-page-preview>
      <ng-template let-mobile>
        @if (failed()) {
          <p class="alert alert-error m-2" role="status">
            No se pudo cargar todo el catálogo para la vista previa.
          </p>
        } @else if (!published()) {
          <p class="p-3 text-sm">
            Los productos y combos se verán cuando estén publicados junto con la marca.
          </p>
        } @else if (loading()) {
          <p class="p-3 text-sm" role="status">Cargando catálogo…</p>
        }
        @if (published() && !failed() && !loading() && emptyCatalog()) {
          <p class="border-b border-ink/10 bg-surface p-3 text-sm text-ink-muted" role="status">
            {{ emptyCatalog() }}
          </p>
        }
        <section
          aria-label="Página de la marca"
          class="mx-auto bg-surface font-sans text-ink [overflow-wrap:anywhere]"
          [style.max-width.px]="mobile ? 390 : null"
          [style]="variables()"
        >
          <div class="flex min-h-16 items-center gap-3 border-b-4 border-primary px-4 py-2">
            @if (brand().logo?.image; as image) {
              <sps-picture
                class="min-w-0"
                imageClass="max-h-12 max-w-full w-auto"
                sizes="12rem"
                [image]="image"
                [alt]="brand().name"
              />
            } @else {
              <span class="text-lg font-bold text-primary">{{ brand().name }}</span>
            }
          </div>
          @for (section of visible(); track $index) {
            @let list =
              section.type === 'BUNDLES'
                ? combos()
                : section.type === 'NEWEST'
                  ? latest()
                  : products();
            @let grid =
              section.type === 'BUNDLES' ||
              section.type === 'NEWEST' ||
              section.type === 'FEATURED';
            @let star = section.type === 'SPOTLIGHT' ? product(section.productSlug) : null;
            @if (section.type === 'SPOTLIGHT' ? star : !grid || list.length) {
              <sps-landing-block
                [block]="section"
                [name]="brand().name"
                [slug]="brand().slug"
                [preview]="true"
                [mobile]="mobile"
                [product]="star"
                [contact]="contact()"
              >
                @if (grid) {
                  <ul class="offers">
                    @for (p of list; track p.slug) {
                      <li>
                        @if (p.image; as image) {
                          <sps-picture
                            [image]="image"
                            [alt]="p.imageAlt"
                            sizes="15rem"
                            imageClass="aspect-square w-full rounded-brand bg-white object-contain p-2"
                          />
                        }
                        <p class="mt-2 font-medium">{{ p.name }}</p>
                        <p class="font-bold">{{ bs(p.price) }}</p>
                      </li>
                    }
                  </ul>
                }
              </sps-landing-block>
            }
          }
        </section>
      </ng-template>
    </spa-page-preview>
  `,
  styles: `
    .offers {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
    }
    @container (min-width:48rem) {
      .offers {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
    @container (min-width:80rem) {
      .offers {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
    }
  `,
})
export class BrandPreview {
  readonly brand = input.required<Brand>();
  readonly theme = input.required<ThemeValues>();
  readonly sections = input.required<PageSection[]>();
  private readonly frame = viewChild.required(PagePreview);
  protected readonly bs = formatBs;
  protected readonly variables = computed(() => themeVariables(this.theme()));
  protected readonly visible = computed(() =>
    landingSections({
      ...this.brand(),
      sections: this.sections()
        .filter((s) => s.enabled)
        .map((s) => ({
          ...s,
          desktopImage: s.desktopImage?.image ?? null,
          mobileImage: s.mobileImage?.image ?? null,
        })),
      hiddenTypes: this.sections()
        .filter((s) => !s.enabled)
        .map((s) => s.type),
    }),
  );
  protected readonly published = computed(() => this.brand().status === 'PUBLISHED');
  private readonly slug = computed(() => (this.published() ? this.brand().slug : undefined));
  private readonly featured = httpResource<LandingProduct[]>(() =>
    this.slug()
      ? PUBLIC + '/brands/' + encodeURIComponent(this.slug()!) + '/featured-products'
      : undefined,
  );
  private readonly newest = httpResource<{ items: LandingProduct[] }>(() =>
    this.slug()
      ? {
          url: PUBLIC + '/products',
          params: { sort: 'NEWEST', brand: this.slug()!, size: 100 },
        }
      : undefined,
  );
  private readonly bundles = httpResource<PreviewBundle[]>(() =>
    this.slug() ? { url: PUBLIC + '/bundles', params: { brand: this.slug()! } } : undefined,
  );
  private readonly settings = httpResource<{ whatsapp: string | null }>(() => PUBLIC + '/settings');
  protected readonly contact = computed(() =>
    this.settings.hasValue() ? this.settings.value().whatsapp : null,
  );
  private readonly catalog = computed(() =>
    this.newest.hasValue() ? this.newest.value().items : [],
  );
  protected readonly latest = computed(() => this.catalog().slice(0, BRAND_PRODUCTS));
  protected readonly products = computed(() =>
    this.featured.hasValue() && this.featured.value().length
      ? this.featured.value()
      : this.latest(),
  );
  protected readonly combos = computed(() =>
    this.bundles.hasValue()
      ? this.bundles.value().map((p) => ({
          ...p,
          image: p.images[0]?.image ?? null,
          imageAlt: p.images[0]?.alt ?? '',
        }))
      : [],
  );
  private readonly resources = [this.newest, this.featured, this.bundles, this.settings];
  protected readonly loading = computed(() => this.resources.some((r) => r.isLoading()));
  protected readonly failed = computed(() => this.resources.some((r) => r.error()));
  protected readonly emptyCatalog = computed(() => {
    const types = new Set(this.visible().map((section) => section.type));
    const noProducts =
      (!this.products().length && (types.has('FEATURED') || types.has('SPOTLIGHT'))) ||
      (!this.latest().length && types.has('NEWEST'));
    const noBundles =
      !this.combos().length && this.sections().some((s) => s.type === 'BUNDLES' && s.enabled);
    if (noProducts && noBundles)
      return 'Los bloques de productos y combos aparecerán cuando se publiquen artículos de la marca.';
    if (noProducts)
      return 'Los bloques de productos aparecerán cuando la marca tenga productos publicados.';
    if (noBundles) return 'El bloque de combos aparecerá cuando la marca tenga combos publicados.';
    return null;
  });
  protected product(slug: string | null | undefined): LandingProduct | null {
    return (
      (slug ? this.catalog().find((product) => product.slug === slug) : this.products()[0]) ?? null
    );
  }

  expand() {
    this.frame().expand();
  }
}
