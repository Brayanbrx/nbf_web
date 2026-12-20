import { Component, computed, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { BrandContext } from './core/brand-context';
import { whatsappPlace } from './core/whatsapp-place';

@Component({
  selector: 'sp-root',
  imports: [RouterOutlet],
  // Las variables de la marca se aplican aquí: todo lo que hay dentro cambia de colores a la vez.
  host: {
    class: 'sp-theme block bg-surface font-sans text-ink',
    '[style]': 'variables()',
    '(click)': 'countWhatsapp($event)',
  },
  template: `
    <div role="status">
      @if (loading()) {
        <div class="sp-loading"><span class="sr-only">Cargando…</span></div>
      }
    </div>
    <router-outlet />
  `,
})
export class App {
  private readonly router = inject(Router);
  protected readonly variables = inject(BrandContext).variables;
  /** La primera página ya llega del servidor: solo se avisa al pasar de una a otra. */
  protected readonly loading = computed(
    () => this.router.currentNavigation()?.previousNavigation != null,
  );

  /** Suma al total del día. `sendBeacon` llega aunque la página se cierre al abrir WhatsApp. */
  protected countWhatsapp(event: Event): void {
    if ((event.target as Element).closest('a[href^="https://wa.me/"]')) {
      const body = JSON.stringify({ place: whatsappPlace(this.router.url) });
      navigator.sendBeacon(
        '/api/v1/public/events/whatsapp',
        new Blob([body], { type: 'application/json' }),
      );
    }
  }
}
