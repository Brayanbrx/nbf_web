import { NgTemplateOutlet } from '@angular/common';
import { Component, TemplateRef, computed, contentChild, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LandingProduct, LandingSection } from '../brand-sections';
import { HomeTheme, homeVariables } from '../brand-theme';
import { HomeHero } from './home-hero';
import { LandingBlock } from './landing-block';

export interface HomeDesign {
  theme: HomeTheme | null;
  sections: LandingSection[];
}

export interface HomeCatalog {
  featured: LandingProduct[];
  newest: LandingProduct[];
  goals: { name: string }[];
  bundles: { name: string }[];
  spotlights?: Record<string, LandingProduct>;
}

/** El panel proyecta fichas abreviadas. La tienda conserva sus enlaces y controles de compra. */
@Component({
  selector: 'sps-home-layout',
  imports: [HomeHero, LandingBlock, NgTemplateOutlet, RouterLink],
  host: {
    class: 'block @container bg-surface text-ink font-sans [overflow-wrap:anywhere]',
    '[style]': 'variables()',
  },
  template: `
    @if (!hasHero() && !preview()) {
      <h1 class="sr-only">{{ name() }}</h1>
    }
    @for (s of visible(); track $index; let first = $first) {
      @let part = dynamic(s);
      @if (part) {
        <section
          [class.bg-surface-alt]="s.type === 'GOALS' || s.type === 'BUNDLES'"
          [class.bg-primary-soft]="s.type === 'BUY_STEPS'"
          [attr.aria-labelledby]="preview() ? null : part.id"
        >
          <div class="wrap py-10 @[40rem]:py-14">
            <div class="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div class="min-w-0">
                <h2
                  [id]="preview() ? null : part.id"
                  class="text-title font-bold text-primary after:mt-3 after:block after:h-1 after:w-12 after:rounded-full after:bg-accent"
                >
                  {{ s.title || part.title }}
                </h2>
                @if (s.body) {
                  <p class="mt-3 max-w-prose whitespace-pre-line">{{ s.body }}</p>
                }
              </div>
              @if (s.type === 'BUNDLES') {
                <a [routerLink]="preview() ? null : '/combos'" class="btn-link"
                  >Ver todos los combos</a
                >
              } @else if (s.type === 'FEATURED' || s.type === 'NEWEST') {
                <a [routerLink]="preview() ? null : '/productos'" class="btn-link"
                  >Ver todos los productos</a
                >
              }
            </div>
            <ng-container
              [ngTemplateOutlet]="content()"
              [ngTemplateOutletContext]="{
                $implicit: s.type,
                products: s.type === 'NEWEST' ? recent() : catalog().featured,
              }"
            />
          </div>
        </section>
      } @else if (s.type === 'HERO' && !s.desktopImage && !s.mobileImage) {
        <sp-home-hero [block]="s" [product]="hero()" [preview]="preview()" />
      } @else {
        <sps-landing-block
          [block]="s"
          [name]="name()"
          slug=""
          [product]="product(s)"
          [contact]="contact()"
          [first]="first"
          [preview]="preview()"
          [mobile]="mobile()"
        />
      }
    } @empty {
      @if (preview()) {
        <p class="p-6">
          No hay contenido para mostrar. Revisa las secciones visibles y los artículos publicados.
        </p>
      } @else {
        <div class="wrap py-14">
          <a class="btn btn-primary" routerLink="/productos">Ver productos</a>
        </div>
      }
    }
  `,
})
export class HomeLayout {
  readonly design = input.required<HomeDesign>();
  readonly catalog = input.required<HomeCatalog>();
  readonly name = input.required<string>();
  readonly brandCount = input.required<number>();
  readonly stepCount = input.required<number>();
  readonly contact = input<string | null>(null);
  readonly preview = input(false);
  readonly mobile = input(false);
  protected readonly content = contentChild.required(TemplateRef);
  protected readonly variables = computed(() => homeVariables(this.design().theme));
  protected readonly visible = computed(() =>
    this.design().sections.filter((s) => {
      if (s.type === 'SPOTLIGHT') return !!this.product(s);
      return this.dynamic(s)?.count !== 0;
    }),
  );
  protected readonly hasHero = computed(() =>
    this.design().sections.some((s) => s.type === 'HERO'),
  );
  protected readonly hero = computed(() => {
    const { featured, newest } = this.catalog();
    return [...featured, ...newest].find((p) => p.image) ?? null;
  });
  protected readonly recent = computed(() => {
    const { featured, newest } = this.catalog();
    const shown = new Set(
      this.design().sections.some((s) => s.type === 'FEATURED') ? featured.map((p) => p.slug) : [],
    );
    return newest.filter((p) => !shown.has(p.slug));
  });
  protected product(s: LandingSection) {
    if (s.type !== 'SPOTLIGHT') return null;
    const { featured, newest, spotlights } = this.catalog();
    if (!s.productSlug) return featured[0] ?? newest[0] ?? null;
    return spotlights && Object.hasOwn(spotlights, s.productSlug)
      ? spotlights[s.productSlug]
      : null;
  }
  protected dynamic(s: LandingSection) {
    switch (s.type) {
      case 'BRANDS':
        return {
          id: 'marcas',
          title: this.brandCount() === 1 ? 'Nuestra marca' : 'Nuestras marcas',
          count: this.brandCount(),
        };
      case 'GOALS':
        return {
          id: 'objetivos',
          title: '¿Qué estás buscando?',
          count: this.catalog().goals.length,
        };
      case 'BUY_STEPS':
        return { id: 'comprar', title: 'Cómo comprar', count: this.stepCount() };
      case 'FEATURED':
        return { id: 'destacados', title: 'Destacados', count: this.catalog().featured.length };
      case 'NEWEST':
        return { id: 'nuevos', title: 'Recién llegados', count: this.recent().length };
      case 'BUNDLES':
        return { id: 'combos', title: 'Combos', count: this.catalog().bundles.length };
      default:
        return null;
    }
  }
}
