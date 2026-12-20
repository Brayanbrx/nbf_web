import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, input, resource, viewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  BrandColors,
  HomeDesign,
  HomeLayout,
  LandingProduct,
  MediaImage,
  Picture,
  themeVariables,
  formatBs,
} from 'shared';
import { Page } from '../../core/api';
import { TextItem } from '../../core/content-api';
import { PagePreview } from '../../layout/sections/page-preview';

const PUBLIC = '/api/v1/public';
interface Brand {
  name: string;
  slug: string;
  logo: MediaImage | null;
  tagline: string | null;
  theme: BrandColors;
}
interface Bundle {
  name: string;
  slug: string;
  price: string;
  images: { image: MediaImage; alt: string }[];
}
interface Site {
  siteName: string;
  whatsapp: string | null;
  texts: { steps: TextItem[] };
}

@Component({
  selector: 'spa-home-preview',
  imports: [HomeLayout, PagePreview, Picture],
  host: { class: 'block min-w-0' },
  template: `
    <spa-page-preview>
      <ng-template let-mobile>
        @if (failed()) {
          <p class="alert alert-error" role="status">
            Faltan datos del catálogo en la vista previa.
          </p>
        } @else if (loading()) {
          <p class="p-3 text-sm" role="status">Cargando catálogo…</p>
        }
        <sps-home-layout
          class="mx-auto"
          [style.max-width.px]="mobile ? 390 : null"
          [design]="design()"
          [catalog]="catalog()"
          [name]="site()?.siteName ?? 'Salud Plena Bolivia'"
          [contact]="site()?.whatsapp ?? null"
          [stepCount]="steps().length"
          [brandCount]="brands().length"
          [preview]="true"
          [mobile]="mobile"
        >
          <ng-template let-type let-products="products">
            @switch (type) {
              @case ('GOALS') {
                <ul class="flex flex-wrap gap-3">
                  @for (goal of catalog().goals; track $index) {
                    <li class="rounded-full bg-surface px-4 py-3 ring-1 ring-ink/15">
                      {{ goal.name }}
                    </li>
                  }
                </ul>
              }
              @case ('BRANDS') {
                <ul class="grid gap-4" [class.multi]="brands().length > 1">
                  @for (brand of brands(); track brand.slug) {
                    <li
                      class="relative flex min-h-64 flex-col justify-between gap-6 overflow-hidden rounded-brand bg-primary p-6 font-sans text-on-primary"
                      [style]="variables(brand.theme)"
                    >
                      <span
                        class="absolute -top-24 -right-20 size-60 rounded-full border-[2rem] border-accent"
                        aria-hidden="true"
                      ></span>
                      @if (brand.logo; as logo) {
                        <sps-picture
                          class="relative self-start rounded-brand bg-white p-3"
                          [image]="logo"
                          alt=""
                          sizes="10rem"
                          imageClass="h-9 w-auto max-w-40 object-contain"
                        />
                      }
                      <div class="relative">
                        <h3 class="text-3xl font-bold">{{ brand.name }}</h3>
                        {{ brand.tagline }}
                      </div>
                    </li>
                  }
                </ul>
              }
              @case ('BUY_STEPS') {
                <ol class="grid gap-6 @[40rem]:grid-cols-2 @[64rem]:grid-cols-4">
                  @for (step of steps(); track $index) {
                    <li>
                      <span class="text-4xl font-bold text-primary">{{ $index + 1 }}</span>
                      <h3 class="mt-2 text-xl font-bold">{{ step.title }}</h3>
                      {{ step.text }}
                    </li>
                  }
                </ol>
              }
              @default {
                <ul class="grid grid-cols-2 gap-4 @[48rem]:grid-cols-3 @[80rem]:grid-cols-4">
                  @for (p of type === 'BUNDLES' ? catalog().bundles : products; track p.slug) {
                    <li>
                      @if (p.image) {
                        <sps-picture
                          [image]="p.image"
                          [alt]="p.imageAlt"
                          sizes="15rem"
                          imageClass="aspect-square w-full rounded-brand bg-white object-contain p-2"
                        />
                      }
                      <h3 class="mt-2 font-semibold">{{ p.name }}</h3>
                      <p class="font-bold">{{ bs(p.price) }}</p>
                    </li>
                  }
                </ul>
              }
            }
          </ng-template>
        </sps-home-layout>
      </ng-template>
    </spa-page-preview>
  `,
  styles: `
    @container (min-width:48rem) {
      .multi {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @container (min-width:80rem) {
      .multi:has(> :last-child:nth-child(3n)) {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
  `,
})
export class HomePreview {
  readonly design = input.required<HomeDesign>();
  private readonly frame = viewChild.required(PagePreview);
  protected readonly bs = formatBs;
  protected readonly variables = themeVariables;
  private readonly http = inject(HttpClient);
  private readonly settings = httpResource<Site>(() => PUBLIC + '/settings');
  private readonly published = httpResource<Brand[]>(() => PUBLIC + '/brands');
  private readonly goals = httpResource<{ name: string }[]>(() => PUBLIC + '/wellness-goals');
  private readonly featured = httpResource<LandingProduct[]>(() => PUBLIC + '/featured-products');
  private readonly bundles = httpResource<Bundle[]>(() => PUBLIC + '/bundles');
  private readonly all = resource({
    loader: async ({ abortSignal }) => {
      const result: LandingProduct[] = [];
      for (let page = 0; !abortSignal.aborted; page++) {
        const data = await firstValueFrom(
          this.http.get<Page<LandingProduct>>(PUBLIC + '/products', {
            params: { sort: 'NEWEST', size: 100, page },
          }),
        );
        result.push(...data.items);
        if (!data.items.length || result.length >= data.total || data.items.length < 100) break;
      }
      return result;
    },
  });
  private readonly list = computed(() => (this.all.hasValue() ? this.all.value() : []));
  readonly products = computed(() => this.list().map((p) => ({ slug: p.slug, label: p.name })));
  protected readonly site = computed(() =>
    this.settings.hasValue() ? this.settings.value() : null,
  );
  protected readonly steps = computed(() => this.site()?.texts.steps ?? []);
  protected readonly brands = computed(() =>
    this.published.hasValue() ? this.published.value() : [],
  );
  protected readonly catalog = computed(() => ({
    featured: this.featured.hasValue() ? this.featured.value() : [],
    newest: this.list().slice(0, 8),
    goals: this.goals.hasValue() ? this.goals.value() : [],
    spotlights: Object.fromEntries(this.list().map((p) => [p.slug, p])),
    bundles: this.bundles.hasValue()
      ? this.bundles
          .value()
          .slice(0, 4)
          .map((b) => ({
            ...b,
            image: b.images[0]?.image ?? null,
            imageAlt: b.images[0]?.alt ?? '',
          }))
      : [],
  }));
  private readonly sources = [
    this.published,
    this.bundles,
    this.all,
    this.settings,
    this.goals,
    this.featured,
  ];
  protected readonly failed = computed(() => this.sources.some((s) => s.error()));
  protected readonly loading = computed(() => this.sources.some((s) => s.isLoading()));

  expand() {
    this.frame().expand();
  }
}
