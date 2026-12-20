import { httpResource } from '@angular/common/http';
import { Component, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ADMIN, Page } from '../../core/api';
import { LoadState } from '../../layout/load-state';
import { Pagination } from '../../layout/pagination';
import { CUSTOMER_STATUS, CustomerRow } from './customer';

@Component({
  selector: 'spa-customers-page',
  imports: [RouterLink, LoadState, Pagination],
  template: `
    <h1 class="text-2xl font-semibold">Clientes</h1>
    <p class="mt-1 text-ink-muted">
      Aquí aparecen las personas que crearon una cuenta en la tienda.
    </p>
    <form
      class="mt-6 grid max-w-4xl items-end gap-3 md:grid-cols-[1fr_auto_auto]"
      role="search"
      (submit)="search($event, q.value, state.value)"
    >
      <div class="min-w-0">
        <label class="field-label" for="q">Buscar por nombre o correo</label>
        <input id="q" class="input" type="search" #q maxlength="254" autocomplete="off" />
      </div>
      <div class="min-w-0">
        <label class="field-label" for="estado">Estado de la cuenta</label>
        <select class="input" id="estado" #state (change)="search($event, q.value, state.value)">
          <option value="">Todos</option>
          @for (option of options; track option[0]) {
            <option [value]="option[0]">{{ option[1] }}</option>
          }
        </select>
      </div>
      <button class="btn btn-primary">Buscar</button>
    </form>
    <div class="mt-6 max-w-4xl">
      <spa-load-state [resource]="customers" />
      @if (customers.hasValue()) {
        @let data = customers.value();
        @if (data.items.length) {
          <ul class="divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10">
            @for (customer of data.items; track customer.id) {
              <li class="flex flex-wrap items-center justify-between gap-2 p-4">
                <div class="min-w-0 [overflow-wrap:anywhere]">
                  <a class="link" [routerLink]="['/clientes', customer.id]">{{ customer.name }}</a>
                  <p class="text-sm text-ink-muted">{{ customer.email }}</p>
                </div>
                <span
                  class="text-sm font-medium"
                  [class.text-success]="customer.status === 'ACTIVE'"
                >
                  {{ labels[customer.status] }}
                </span>
              </li>
            }
          </ul>
          <spa-pagination [data]="data" (moved)="page.set($event)" />
        } @else {
          <p class="card" role="status">
            {{
              filters().query || filters().status
                ? 'Ninguna cuenta coincide con la búsqueda.'
                : 'Todavía no hay cuentas de clientes.'
            }}
          </p>
        }
      }
    </div>
  `,
})
export class CustomersPage {
  protected readonly labels = CUSTOMER_STATUS;
  protected readonly options = Object.entries(CUSTOMER_STATUS);
  protected readonly filters = signal({ query: '', status: '' });
  protected readonly page = linkedSignal({ source: this.filters, computation: () => 0 });
  protected readonly customers = httpResource<Page<CustomerRow>>(() => {
    const { query, status } = this.filters();
    const params: Record<string, string | number> = { page: this.page() };
    if (status) params['status'] = status;
    return query
      ? { url: `${ADMIN}/customers/search`, method: 'POST', body: { query }, params }
      : { url: `${ADMIN}/customers`, params };
  });

  protected search(event: Event, query: string, status: string) {
    event.preventDefault();
    this.filters.set({ query: query.trim(), status });
  }
}
