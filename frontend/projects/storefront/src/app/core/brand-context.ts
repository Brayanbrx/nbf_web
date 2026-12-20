import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, ResolveEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { fallbackUrl, themeVariables } from 'shared';
import { BrandSummary } from '../catalog/catalog-api';
import { Site } from './site';

/** Marca con la que se viste una página: se declara en la ruta, en `data.brandOf`. */
export type RouteBrand = (route: ActivatedRouteSnapshot) => BrandSummary | string | undefined;

const SITE_ICON = { type: 'image/svg+xml', href: 'brand/isotipo.svg' };
const SITE_COLOR = '#0053a6';

/**
 * Identidad de la página abierta. Se decide cuando la navegación ya tiene sus datos y antes de pintar: por eso
 * el HTML del servidor llega con los colores de la marca y en el navegador cambian junto con el contenido.
 */
@Injectable({ providedIn: 'root' })
export class BrandContext {
  private readonly site = inject(Site);
  private readonly document = inject(DOCUMENT);
  private readonly current = signal<{ brand: BrandSummary; landing: boolean } | null>(null);

  readonly brand = computed(() => this.current()?.brand ?? null);
  /** En su propia página, la marca también pone el encabezado, el menú y el pie. */
  readonly landing = computed(() => this.current()?.landing ?? false);
  readonly variables = computed(() => {
    const brand = this.brand();
    return brand ? themeVariables(brand.theme) : null;
  });

  constructor() {
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof ResolveEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        let route = event.state.root;
        while (route.firstChild) {
          route = route.firstChild;
        }
        const found = (route.data['brandOf'] as RouteBrand | undefined)?.(route);
        const brand =
          typeof found === 'string' ? this.site.brands().find(({ slug }) => slug === found) : found;
        this.current.set(brand ? { brand, landing: typeof found !== 'string' } : null);
      });
    effect(() => this.paintBrowser());
  }

  /** Ícono de la pestaña y color de la barra del navegador en el teléfono. */
  private paintBrowser(): void {
    const theme = this.brand()?.theme;
    const icon = theme?.favicon
      ? { type: 'image/png', href: fallbackUrl(theme.favicon) }
      : SITE_ICON;
    const link = this.document.head.querySelector('link[rel=icon]');
    if (link && link.getAttribute('href') !== icon.href) {
      link.setAttribute('type', icon.type);
      link.setAttribute('href', icon.href);
    }
    this.document.head
      .querySelector('meta[name=theme-color]')
      ?.setAttribute('content', theme?.primaryColor ?? SITE_COLOR);
  }
}
