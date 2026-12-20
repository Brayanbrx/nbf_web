import { Component, ElementRef, computed, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { Picture } from 'shared';
import { BrandContext } from '../core/brand-context';
import { Site } from '../core/site';
import { Cart } from '../order/cart';
import { countOf } from '../order/order-messages';
import { Icon } from './icon';

const EXACT = { exact: true };
const ANY_QUERY = {
  paths: 'subset',
  queryParams: 'ignored',
  fragment: 'ignored',
  matrixParams: 'ignored',
} as const;

/**
 * Encabezado de toda la tienda. Con una marca abierta muestra su logo y sus colores; en la página de la marca,
 * también su menú. Siempre queda el enlace para volver a Salud Plena.
 */
@Component({
  selector: 'sp-store-header',
  imports: [Icon, Picture, RouterLink, RouterLinkActive],
  template: `
    @if (brand(); as brand) {
      <nav class="bg-deep text-white" aria-label="Volver">
        <div class="wrap">
          <a
            routerLink="/"
            class="inline-flex min-h-11 items-center gap-2 text-sm underline-offset-4 outline-white hover:underline"
          >
            <img src="brand/isotipo-blanco.svg" alt="" width="20" height="20" />
            Volver a {{ site.name() }}
          </a>
        </div>
      </nav>
    }
    <header class="border-b border-ink/10 bg-surface">
      <div class="wrap flex flex-wrap items-center gap-x-2 gap-y-3 py-3 lg:gap-x-2 xl:gap-x-6">
        @if (brand(); as brand) {
          <a
            [routerLink]="['/marcas', brand.slug]"
            class="mr-auto flex min-h-11 items-center lg:mr-0"
            [attr.aria-label]="'Página de ' + brand.name"
          >
            @if (brand.logo; as logo) {
              <sps-picture
                imageClass="h-11 w-auto max-w-44 object-contain object-left"
                sizes="11rem"
                alt=""
                [image]="logo"
                [eager]="true"
              />
            } @else {
              <span class="text-xl font-bold text-primary">{{ brand.name }}</span>
            }
          </a>
        } @else {
          <a
            routerLink="/"
            class="mr-auto flex min-h-11 items-center gap-2 lg:mr-0"
            [attr.aria-label]="site.name() + ', ir al inicio'"
          >
            @if (site.logoHasName()) {
              <img
                src="brand/logo-horizontal.svg"
                alt=""
                width="173"
                height="48"
                class="h-10 w-auto sm:h-12"
              />
            } @else {
              <img src="brand/isotipo.svg" alt="" width="44" height="44" />
              <span class="text-xl font-bold text-primary">{{ site.name() }}</span>
            }
          </a>
        }

        <nav aria-label="Principal" class="hidden lg:block">
          <ul class="flex items-center gap-x-1">
            @for (item of menu(); track item.label) {
              <li>
                <a
                  class="nav-link lg:max-xl:px-2"
                  routerLinkActive="nav-link-active"
                  ariaCurrentWhenActive="page"
                  [routerLink]="item.path"
                  [queryParams]="item.params"
                  [routerLinkActiveOptions]="item.active"
                  >{{ item.label }}</a
                >
              </li>
            }
          </ul>
        </nav>

        <form
          #form
          role="search"
          action="/productos"
          method="get"
          class="relative order-last w-full lg:order-none lg:ml-auto lg:w-auto lg:max-w-80 lg:min-w-36 lg:flex-1"
          (submit)="search($event, form)"
        >
          <label for="buscar" class="sr-only">Buscar productos</label>
          <input
            id="buscar"
            name="buscar"
            type="search"
            class="input rounded-full pr-12 pl-5"
            maxlength="100"
            autocomplete="off"
            enterkeyhint="search"
            [attr.placeholder]="'Buscar' + (brand() ? ' en ' + brand()!.name : ' productos')"
            [value]="term()"
          />
          @if (brand(); as brand) {
            <input type="hidden" name="marca" [value]="brand.slug" />
          }
          <button
            class="absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center rounded-full text-primary hover:text-primary-strong"
            aria-label="Buscar"
          >
            <sp-icon name="SEARCH" class="size-5" />
          </button>
        </form>

        <a routerLink="/mi-cuenta" class="nav-link max-sm:hidden" aria-label="Mi cuenta">
          <sp-icon name="ACCOUNT" class="size-6" />
        </a>
        <a routerLink="/carrito" class="nav-link relative" [attr.aria-label]="cartLabel()">
          <sp-icon name="CART" class="size-6" />
          @if (cart.units(); as units) {
            <span
              class="absolute top-0 right-0 min-w-5 rounded-full bg-primary px-1.5 text-center text-xs leading-5 font-semibold text-on-primary"
              >{{ units > 99 ? '99+' : units }}</span
            >
          }
        </a>

        <details #mobileMenu class="relative lg:hidden">
          <summary class="nav-link cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <sp-icon name="MENU" class="size-6" />
            Menú
          </summary>
          <nav
            aria-label="Menú"
            class="absolute top-full right-0 z-40 mt-2 w-64 rounded-brand bg-surface p-2 shadow-xl ring-1 ring-ink/15"
          >
            <ul>
              @for (item of menu(); track item.label) {
                <li>
                  <a
                    class="nav-link w-full text-lg"
                    routerLinkActive="nav-link-active"
                    ariaCurrentWhenActive="page"
                    [routerLink]="item.path"
                    [queryParams]="item.params"
                    [routerLinkActiveOptions]="item.active"
                    >{{ item.label }}</a
                  >
                </li>
              }
              <li class="sm:hidden">
                <a routerLink="/mi-cuenta" class="nav-link w-full text-lg">Mi cuenta</a>
              </li>
            </ul>
          </nav>
        </details>
      </div>
    </header>
  `,
})
export class StoreHeader {
  protected readonly site = inject(Site);
  protected readonly cart = inject(Cart);
  protected readonly cartLabel = computed(() => {
    const units = this.cart.units();
    return units ? `Carrito, ${countOf(units, 'unidad', 'unidades')}` : 'Carrito';
  });
  private readonly context = inject(BrandContext);
  private readonly router = inject(Router);
  private readonly mobileMenu = viewChild<ElementRef<HTMLDetailsElement>>('mobileMenu');
  protected readonly brand = this.context.brand;
  private readonly opened = this.router.events.pipe(
    filter((event) => event instanceof NavigationEnd),
  );
  private readonly url = toSignal(
    this.opened.pipe(
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { requireSync: true },
  );
  /** Lo buscado sigue escrito mientras se miran los resultados. */
  protected readonly term = computed(() => {
    const term: unknown = this.router.parseUrl(this.url()).queryParams['buscar'];
    return typeof term === 'string' ? term : '';
  });

  protected readonly menu = computed(() => {
    const brand = this.context.landing() ? this.brand() : null;
    const start = brand
      ? [{ label: brand.name, path: `/marcas/${brand.slug}`, params: {}, active: EXACT }]
      : [
          { label: 'Inicio', path: '/', params: {}, active: EXACT },
          { label: 'Marcas', path: this.site.brandsPath(), params: {}, active: ANY_QUERY },
        ];
    const products = brand ? { marca: brand.slug } : {};
    return [
      ...start,
      { label: 'Productos', path: '/productos', params: products, active: ANY_QUERY },
      ...(this.site.settings().bundles && !brand
        ? [{ label: 'Combos', path: '/combos', params: {}, active: ANY_QUERY }]
        : []),
      { label: 'Cómo comprar', path: '/como-comprar', params: {}, active: ANY_QUERY },
      { label: 'Contacto', path: '/contacto', params: {}, active: ANY_QUERY },
    ];
  });

  constructor() {
    this.opened
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.mobileMenu()?.nativeElement.removeAttribute('open'));
  }

  protected search(event: Event, form: HTMLFormElement): void {
    event.preventDefault();
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? '').trim() || null;
    void this.router.navigate(['/productos'], {
      queryParams: { marca: value('marca'), buscar: value('buscar') },
    });
  }
}
