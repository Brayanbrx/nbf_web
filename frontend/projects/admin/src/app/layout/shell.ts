import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, skip } from 'rxjs';
import { Submission } from 'shared';
import { Session } from '../core/session';

interface MenuItem {
  path: string;
  label: string;
  permission?: string;
}

/** Cada módulo añade aquí su entrada cuando existe; el menú muestra solo lo permitido. */
const MENU: MenuItem[] = [
  { path: '/', label: 'Inicio' },
  { path: '/pedidos', label: 'Pedidos', permission: 'orders.read' },
  { path: '/clientes', label: 'Clientes', permission: 'customers.read' },
  { path: '/pagina-de-inicio', label: 'Página de inicio', permission: 'settings.read' },
  { path: '/marcas', label: 'Marcas', permission: 'brands.read' },
  { path: '/productos', label: 'Productos', permission: 'products.read' },
  { path: '/combos', label: 'Combos', permission: 'bundles.read' },
  { path: '/categorias', label: 'Categorías', permission: 'categories.read' },
  { path: '/objetivos', label: 'Objetivos de bienestar', permission: 'wellness.read' },
  { path: '/imagenes', label: 'Imágenes', permission: 'media.read' },
  { path: '/paginas', label: 'Páginas legales', permission: 'content.read' },
  { path: '/ajustes', label: 'Ajustes', permission: 'settings.read' },
  { path: '/respaldos', label: 'Respaldos', permission: 'backups.read' },
  { path: '/usuarios', label: 'Usuarios', permission: 'users.read' },
  { path: '/roles', label: 'Roles', permission: 'roles.read' },
  { path: '/auditoria', label: 'Auditoría', permission: 'audit.read' },
];

@Component({
  selector: 'spa-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a href="#contenido" class="sr-only focus:not-sr-only" (click)="focusContent($event)"
      >Saltar al contenido</a
    >
    <!-- En pantallas anchas el menú queda fijo y se desplaza solo: no alarga las páginas cortas. -->
    <div class="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <header
        class="border-b border-ink/10 bg-surface px-4 py-3 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r lg:border-b-0 lg:px-3 lg:pt-5 lg:pb-3"
      >
        <div class="flex items-center justify-between lg:block lg:shrink-0 lg:px-2">
          <a routerLink="/" class="inline-block">
            <img
              src="brand/logo-horizontal.svg"
              alt="Salud Plena, inicio del panel"
              width="173"
              height="48"
              class="h-11 w-auto"
            />
          </a>
          <button
            type="button"
            class="btn btn-secondary lg:hidden"
            aria-controls="menu"
            [attr.aria-expanded]="menuOpen()"
            (click)="menuOpen.set(!menuOpen())"
          >
            Menú
          </button>
        </div>
        <div
          id="menu"
          class="mt-4 lg:mt-5 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col"
          [class.hidden]="!menuOpen()"
        >
          <nav
            aria-label="Panel"
            class="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:p-1"
          >
            <ul class="space-y-1 lg:pointer-fine:space-y-0.5">
              @for (item of menu(); track item.path) {
                <li>
                  <a
                    #link
                    [routerLink]="item.path"
                    routerLinkActive="bg-primary-soft font-medium text-primary"
                    [routerLinkActiveOptions]="{ exact: item.path === '/' }"
                    ariaCurrentWhenActive="page"
                    (isActiveChange)="$event && link.scrollIntoView?.({ block: 'nearest' })"
                    class="flex min-h-11 items-center rounded-brand px-3 hover:bg-surface-alt lg:pointer-fine:min-h-9"
                  >
                    {{ item.label }}
                  </a>
                </li>
              }
            </ul>
          </nav>
          <div class="mt-6 border-t border-ink/10 pt-4 text-sm lg:mx-1 lg:mt-2 lg:shrink-0 lg:pt-3">
            <p class="px-3 font-medium" data-testid="current-user">
              {{ session.profile()?.fullName }}
            </p>
            <p class="px-3 text-ink-muted">{{ session.profile()?.roleName }}</p>
            <a
              routerLink="/mi-contrasena"
              class="mt-2 flex min-h-11 items-center rounded-brand px-3 hover:bg-surface-alt lg:pointer-fine:mt-1 lg:pointer-fine:min-h-9"
            >
              Cambiar mi contraseña
            </a>
            <button
              type="button"
              class="flex min-h-11 w-full cursor-pointer items-center rounded-brand px-3 text-left hover:bg-surface-alt lg:pointer-fine:min-h-9"
              [disabled]="leaving.pending()"
              (click)="logout()"
            >
              Cerrar sesión
            </button>
            @if (leaving.problem(); as problem) {
              <p class="field-error px-3" role="alert">{{ problem.detail }}</p>
            }
          </div>
        </div>
      </header>
      <main
        #content
        id="contenido"
        tabindex="-1"
        class="min-w-0 px-4 py-6 outline-none lg:px-10 lg:py-8"
      >
        <router-outlet />
      </main>
    </div>
  `,
})
export class Shell {
  protected readonly session = inject(Session);
  protected readonly menuOpen = signal(false);
  protected readonly leaving = new Submission();
  protected readonly menu = computed(() =>
    MENU.filter((item) => !item.permission || this.session.has(item.permission)),
  );
  private readonly router = inject(Router);
  private readonly content = viewChild.required<ElementRef<HTMLElement>>('content');

  constructor() {
    // Al cambiar de página, el foco pasa al contenido nuevo para quien usa teclado o lector de pantalla.
    let path = this.router.url.split('?')[0];
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        skip(1),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        const next = event.urlAfterRedirects.split('?')[0];
        this.menuOpen.set(false);
        if (next !== path) {
          this.content().nativeElement.focus();
        }
        path = next;
      });
  }

  protected focusContent(event: Event): void {
    // El href usaría la base /admin/ y recargaría la aplicación.
    event.preventDefault();
    this.content().nativeElement.focus();
  }

  protected async logout(): Promise<void> {
    if (await this.leaving.run(() => this.session.logout())) {
      await this.router.navigate(['/iniciar-sesion']);
    }
  }
}
