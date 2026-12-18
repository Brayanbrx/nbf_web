import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import { SystemStatusService } from 'shared';

/** Pantalla provisional del panel (CSR). El acceso con usuario y permisos llega en F2. */
@Component({
  selector: 'spa-welcome-page',
  template: `
    <main class="min-h-dvh grid place-items-center px-6">
      <section class="w-full max-w-md rounded-brand bg-surface p-8 shadow-sm ring-1 ring-black/5">
        <img src="brand/logo-salud-plena.webp" alt="Salud Plena Bolivia" width="160" height="121" class="mx-auto h-auto w-40" />
        <h1 class="mt-6 text-center text-xl font-semibold text-primary">Panel de administración</h1>
        <p class="mt-2 text-center text-ink-muted">El inicio de sesión del personal se habilita en la fase F2.</p>
        <p class="mt-6 text-center text-sm text-ink-muted" role="status" data-testid="api-status">
          API: <strong class="font-medium text-ink">{{ apiLabel() }}</strong>
        </p>
      </section>
    </main>
  `,
})
export class WelcomePage {
  protected readonly apiLabel = toSignal(
    inject(SystemStatusService)
      .health()
      .pipe(
        map((h) => (h.status === 'UP' ? 'Operativa' : 'No disponible')),
        catchError(() => of('No disponible')),
      ),
    { initialValue: 'Comprobando…' },
  );
}
