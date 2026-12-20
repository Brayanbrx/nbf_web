import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject, input, linkedSignal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatBs, Modal, Submission, TextField } from 'shared';
import { ADMIN, Page } from '../../core/api';
import { ORDER_STATUS, OrderSummary } from '../../core/order-api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { Pagination } from '../../layout/pagination';
import { ProblemAlert } from '../../layout/problem-alert';
import { CustomerDetail } from './customer';

type Purchase = Pick<
  OrderSummary,
  'id' | 'reference' | 'createdAt' | 'status' | 'subtotal' | 'total'
>;

@Component({
  selector: 'spa-customer-page',
  imports: [
    DatePipe,
    RouterLink,
    LoadState,
    Pagination,
    Modal,
    ProblemAlert,
    ReactiveFormsModule,
    TextField,
  ],
  template: `
    <a routerLink="/clientes" class="btn-link">← Clientes</a>
    <spa-load-state [resource]="account" />
    @if (account.hasValue()) {
      @let customer = account.value();
      @let disabled = customer.status === 'DISABLED';
      <div class="max-w-4xl">
        <h1 class="text-2xl font-semibold [overflow-wrap:anywhere]">{{ customer.name }}</h1>
        <p class="mt-1 text-ink-muted [overflow-wrap:anywhere]">{{ customer.email }}</p>
        <section class="card mt-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 class="font-semibold">
              Cuenta
              {{
                disabled ? 'desactivada' : customer.status === 'ACTIVE' ? 'activa' : 'sin verificar'
              }}
            </h2>
            <p class="mt-1 text-sm text-ink-muted">Registrada el {{ customer.createdAt | date }}</p>
          </div>
          @if (session.has('customers.disable') && !customer.erased) {
            <div class="flex flex-wrap gap-2">
              @if (disabled && session.profile()?.protectedRole) {
                <button type="button" class="btn btn-danger" (click)="askErase()">
                  Borrar datos personales
                </button>
              }
              <button
                type="button"
                class="btn"
                [class]="disabled ? 'btn-primary' : 'btn-danger'"
                [disabled]="change.pending()"
                (click)="asking.set(true)"
              >
                {{ disabled ? 'Reactivar cuenta' : 'Desactivar cuenta' }}
              </button>
            </div>
          }
        </section>
        @if (notice()) {
          <p class="alert alert-success mt-4" role="status">{{ notice() }}</p>
        }
        <spa-problem-alert
          class="mt-4 block empty:hidden"
          [problem]="change.problem()"
          (reload)="reload()"
        />
        @if (session.has('orders.read')) {
          <h2 class="mt-8 text-xl font-semibold">Pedidos de la cuenta</h2>
          <p class="mb-4 text-ink-muted">Las compras como invitado quedan fuera del historial.</p>
          <spa-load-state [resource]="orders" />
          @if (orders.hasValue()) {
            @let data = orders.value();
            @if (data.items.length) {
              <ul class="divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10">
                @for (order of data.items; track order.id) {
                  <li class="grid gap-2 p-4 sm:grid-cols-3 sm:items-center">
                    <div>
                      <a [routerLink]="['/pedidos', order.id]" class="link">{{
                        order.reference
                      }}</a>
                      <p class="text-sm text-ink-muted">{{ order.createdAt | date }}</p>
                    </div>
                    <p>{{ orderLabels[order.status] }}</p>
                    <p class="font-semibold sm:text-right">
                      {{ bs(order.total ?? order.subtotal) }}
                      @if (!order.total) {
                        <span class="text-sm font-normal">sin envío</span>
                      }
                    </p>
                  </li>
                }
              </ul>
              <spa-pagination [data]="data" (moved)="page.set($event)" />
            } @else {
              <p class="card">Esta cuenta todavía no tiene pedidos.</p>
            }
          }
        }
        @if (erasing()) {
          <sps-modal heading="¿Borrar los datos de esta persona?" (dismissed)="erasing.set(false)">
            <p class="font-semibold [overflow-wrap:anywhere]">{{ customer.email }}</p>
            <p>
              Se borran su nombre, correo, teléfono y direcciones, también en sus pedidos. Los
              pedidos conservan productos, importes, ciudad y fechas. No se puede deshacer.
            </p>
            <form (submit)="erase($event, customer)" novalidate class="space-y-4">
              <sps-text-field
                label="Tu contraseña"
                type="password"
                autocomplete="current-password"
                [control]="password"
              />
              <spa-problem-alert
                class="block empty:hidden"
                [problem]="erasure.problem()"
                (reload)="reload()"
              />
              <div class="flex flex-wrap justify-end gap-2">
                <button type="button" class="btn btn-secondary" (click)="erasing.set(false)">
                  Cancelar
                </button>
                <button class="btn btn-danger" [disabled]="erasure.pending()">Borrar datos</button>
              </div>
            </form>
          </sps-modal>
        }
        @if (asking()) {
          <sps-modal
            [heading]="disabled ? '¿Reactivar esta cuenta?' : '¿Desactivar esta cuenta?'"
            (dismissed)="asking.set(false)"
          >
            <p class="font-semibold [overflow-wrap:anywhere]">{{ customer.email }}</p>
            <p>
              {{
                disabled
                  ? 'Para ingresar, el cliente tendrá que iniciar sesión y verificar su correo si estaba pendiente.'
                  : 'Se cerrarán todas las sesiones del cliente. Sus pedidos se conservarán y podrá seguir comprando como invitado.'
              }}
            </p>
            <div class="flex flex-wrap justify-end gap-2">
              <button type="button" class="btn btn-secondary" (click)="asking.set(false)">
                Cancelar
              </button>
              <button
                type="button"
                class="btn"
                [class]="disabled ? 'btn-primary' : 'btn-danger'"
                [disabled]="change.pending()"
                (click)="confirm(customer)"
              >
                {{ disabled ? 'Reactivar' : 'Desactivar' }}
              </button>
            </div>
          </sps-modal>
        }
      </div>
    }
  `,
})
export class CustomerPage {
  readonly id = input.required<string>();
  private readonly http = inject(HttpClient);
  protected readonly session = inject(Session);
  protected readonly orderLabels = ORDER_STATUS;
  protected readonly bs = formatBs;
  protected readonly account = httpResource<CustomerDetail>(
    () => `${ADMIN}/customers/${encodeURIComponent(this.id())}`,
  );
  protected readonly page = linkedSignal({ source: this.id, computation: () => 0 });
  protected readonly orders = httpResource<Page<Purchase>>(() =>
    this.session.has('orders.read')
      ? {
          url: `${ADMIN}/orders/by-customer/${encodeURIComponent(this.id())}`,
          params: { page: this.page() },
        }
      : undefined,
  );
  protected readonly asking = linkedSignal({ source: this.id, computation: () => false });
  protected readonly notice = linkedSignal({ source: this.id, computation: () => '' });
  protected readonly change = new Submission();
  protected readonly erasing = linkedSignal({ source: this.id, computation: () => false });
  protected readonly erasure = new Submission();
  protected readonly password = new FormControl('', {
    nonNullable: true,
    validators: Validators.required,
  });

  protected async confirm(customer: CustomerDetail) {
    this.notice.set('');
    this.asking.set(false);
    await this.change.run(async () => {
      const updated = await firstValueFrom(
        this.http.patch<CustomerDetail>(
          `${ADMIN}/customers/${encodeURIComponent(customer.id)}/status`,
          { enabled: customer.status === 'DISABLED', version: customer.version },
        ),
      );
      if (updated.id !== this.id()) return;
      this.account.set(updated);
      this.notice.set(
        updated.status === 'DISABLED'
          ? 'Cuenta desactivada. Se cerraron sus sesiones.'
          : updated.status === 'ACTIVE'
            ? 'Cuenta reactivada. El cliente ya puede iniciar sesión.'
            : 'Cuenta reactivada. El cliente debe solicitar otro enlace y confirmar su correo.',
      );
    });
  }

  protected askErase() {
    this.notice.set('');
    this.password.reset();
    this.erasure.clear();
    this.erasing.set(true);
  }

  protected async erase(event: Event, customer: CustomerDetail) {
    event.preventDefault();
    this.password.markAsTouched();
    if (this.password.invalid) return;
    await this.erasure.run(async () => {
      const updated = await firstValueFrom(
        this.http.post<CustomerDetail>(
          `${ADMIN}/customers/${encodeURIComponent(customer.id)}/erase`,
          { currentPassword: this.password.value, version: customer.version },
        ),
      );
      if (updated.id !== this.id()) return;
      this.erasing.set(false);
      this.account.set(updated);
      this.notice.set('Datos personales borrados.');
    });
  }

  protected reload() {
    this.erasing.set(false);
    this.change.clear();
    this.account.reload();
  }
}
