import { httpResource } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { SystemStatusService } from 'shared';
import { ADMIN } from '../../core/api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';

interface Summary {
  pending: number;
  awaitingAcceptance: number;
  confirmed: number;
  verifiedPayments: number;
  publishedProducts: number;
}

const PLACES = {
  ORDER: 'Desde un pedido',
  CART: 'Desde el carrito',
  CONTACT: 'Desde Contacto',
  HELP: 'Desde Cómo comprar',
  OTHER: 'Desde otra página',
};
interface Interest {
  whatsapp: { place: keyof typeof PLACES; hits: number }[];
  searches: { term: string; hits: number }[];
}

@Component({
  selector: 'spa-home-page',
  imports: [RouterLink, LoadState],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h1 class="text-title font-bold">Hola, {{ session.profile()?.fullName }}</h1>
      <p class="text-sm text-ink-muted" role="status" data-testid="api-status">
        API: {{ apiLabel() }}
      </p>
    </div>
    @if (session.has('analytics.read')) {
      <section class="mt-6" aria-labelledby="overview">
        <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="overview" class="text-xl font-semibold">Resumen de la tienda</h2>
          <button
            type="button"
            class="btn-link"
            [disabled]="summary.isLoading()"
            (click)="summary.reload()"
          >
            {{ summary.isLoading() ? 'Actualizando…' : 'Actualizar' }}
          </button>
        </div>
        <spa-load-state [resource]="summary" />
        @if (summary.hasValue()) {
          @let data = summary.value();
          <div class="grid gap-4 xl:grid-cols-[3fr_2fr]" [attr.aria-busy]="summary.isLoading()">
            <div class="card">
              <h3 class="font-semibold text-primary">Pedidos en curso</h3>
              <ul class="mt-2 divide-y divide-ink/10">
                @for (step of steps; track step.status) {
                  <li class="flex flex-wrap items-center gap-x-4 py-3">
                    <span class="min-w-10 text-3xl font-bold tabular-nums">{{
                      data[step.key]
                    }}</span>
                    <div class="flex-1 basis-44">
                      <p class="font-semibold">{{ step.label }}</p>
                      <p class="text-sm text-ink-muted">{{ step.hint }}</p>
                    </div>
                    @if (session.has('orders.read')) {
                      <a
                        routerLink="/pedidos"
                        [queryParams]="{ estado: step.status }"
                        class="btn-link"
                        [attr.aria-label]="'Ver pedidos: ' + step.label.toLowerCase()"
                        >Ver pedidos</a
                      >
                    }
                  </li>
                }
              </ul>
            </div>
            <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
              <div class="rounded-brand bg-deep p-6 text-on-primary">
                <h3 class="font-semibold">Pagos verificados</h3>
                <p class="my-1 text-4xl font-bold tabular-nums">{{ data.verifiedPayments }}</p>
                <p class="text-sm">
                  Total histórico, incluidos los pagos que luego se devolvieron.
                </p>
              </div>
              <div class="card">
                <h3 class="font-semibold">Productos publicados</h3>
                <p class="my-1 text-4xl font-bold text-success tabular-nums">
                  {{ data.publishedProducts }}
                </p>
                <p class="text-sm text-ink-muted">Visibles en la tienda en este momento.</p>
              </div>
            </div>
          </div>
        }
      </section>
    }
    @if (session.has('analytics.read')) {
      <section class="mt-6" aria-labelledby="interest">
        <h2 id="interest" class="text-xl font-semibold">Interés de los visitantes</h2>
        <p class="text-sm text-ink-muted">
          Últimos 30 días. Son totales: no se guarda quién fue, y no cuentan como pedidos ni ventas.
        </p>
        <spa-load-state [resource]="interest" />
        @if (interest.hasValue()) {
          @let data = interest.value();
          <div class="mt-3 grid items-start gap-4 lg:grid-cols-2">
            <div class="card">
              <h3 class="font-semibold text-primary">Clics para escribir por WhatsApp</h3>
              <ul class="mt-2 divide-y divide-ink/10">
                @for (row of data.whatsapp; track row.place) {
                  <li class="flex justify-between gap-4 py-2">
                    <span>{{ places[row.place] }}</span>
                    <span class="font-semibold tabular-nums">{{ row.hits }}</span>
                  </li>
                } @empty {
                  <li class="py-2 text-ink-muted">Todavía nadie abrió WhatsApp desde la tienda.</li>
                }
              </ul>
            </div>
            <div class="card">
              <h3 class="font-semibold text-primary">Búsquedas sin resultados</h3>
              <ul class="mt-2 divide-y divide-ink/10">
                @for (row of data.searches; track row.term) {
                  <li class="flex justify-between gap-4 py-2">
                    <span class="min-w-0 [overflow-wrap:anywhere]">{{ row.term }}</span>
                    <span class="font-semibold tabular-nums">{{ row.hits }}</span>
                  </li>
                } @empty {
                  <li class="py-2 text-ink-muted">Ninguna búsqueda se quedó sin resultados.</li>
                }
              </ul>
            </div>
          </div>
        }
      </section>
    }
    @if (shortcuts().length) {
      <div class="card mt-6">
        <h2 class="font-semibold">Accesos rápidos</h2>
        <div class="flex flex-wrap gap-x-6">
          @for (link of shortcuts(); track link.path) {
            <a [routerLink]="link.path" class="btn-link">{{ link.label }}</a>
          }
        </div>
      </div>
    } @else if (!session.has('analytics.read')) {
      <p class="card mt-6">
        Usa el menú para abrir las secciones de tu rol. Si falta alguna, pídela a un administrador.
      </p>
    }
  `,
})
export class HomePage {
  protected readonly session = inject(Session);
  protected readonly shortcuts = computed(() =>
    [
      { path: '/pedidos', label: 'Todos los pedidos', permission: 'orders.read' },
      { path: '/clientes', label: 'Ver clientes', permission: 'customers.read' },
      { path: '/marcas', label: 'Ver marcas', permission: 'brands.read' },
      { path: '/productos', label: 'Ver productos', permission: 'products.read' },
      { path: '/ajustes', label: 'Ajustes de la tienda', permission: 'settings.read' },
      { path: '/ajustes/textos', label: 'Textos de la tienda', permission: 'settings.read' },
      { path: '/ajustes/pedidos', label: 'Pedidos y pagos', permission: 'settings.read' },
      { path: '/respaldos', label: 'Ver respaldos', permission: 'backups.read' },
      { path: '/roles', label: 'Ver roles', permission: 'roles.read' },
      { path: '/usuarios', label: 'Ver usuarios', permission: 'users.read' },
    ].filter((link) => this.session.has(link.permission)),
  );
  protected readonly summary = httpResource<Summary>(() =>
    this.session.has('analytics.read') ? `${ADMIN}/orders/summary` : undefined,
  );
  protected readonly interest = httpResource<Interest>(() =>
    this.session.has('analytics.read') ? `${ADMIN}/analytics/interest` : undefined,
  );
  protected readonly places = PLACES;
  protected readonly steps = [
    {
      key: 'pending',
      status: 'PENDING_CONFIRMATION',
      label: 'Solicitudes pendientes',
      hint: 'Revisa existencias y envío.',
    },
    {
      key: 'awaitingAcceptance',
      status: 'PENDING_ACCEPTANCE',
      label: 'Cotizaciones enviadas',
      hint: 'En espera de la respuesta del cliente.',
    },
    {
      key: 'confirmed',
      status: 'CONFIRMED',
      label: 'Pedidos confirmados',
      hint: 'Falta verificar el pago.',
    },
  ] as const;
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
