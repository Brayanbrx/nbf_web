import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ADMIN, Page, User } from '../../core/api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { Pagination } from '../../layout/pagination';

@Component({
  selector: 'spa-users-page',
  imports: [DatePipe, RouterLink, LoadState, Pagination],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold">Usuarios</h1>
      @if (session.has('users.create', 'users.assign_role', 'roles.read')) {
        <a routerLink="/usuarios/nuevo" class="btn btn-primary">Nuevo usuario</a>
      }
    </div>

    <form
      class="mt-6 flex max-w-lg items-end gap-2"
      role="search"
      (submit)="search($event, q.value)"
    >
      <div class="grow">
        <label for="q" class="field-label">Buscar por nombre, usuario o correo</label>
        <input #q id="q" type="search" class="input" autocomplete="off" maxlength="100" />
      </div>
      <button class="btn btn-secondary">Buscar</button>
    </form>

    <div class="mt-6">
      <spa-load-state [resource]="users" />
      @if (users.hasValue()) {
        @if (users.value(); as data) {
          @if (data.items.length) {
            <div
              class="overflow-x-auto rounded-brand bg-surface ring-1 ring-ink/10"
              [attr.aria-busy]="users.isLoading()"
            >
              <table class="w-full text-left text-sm">
                <caption class="sr-only">
                  Usuarios del panel
                </caption>
                <thead class="border-b border-ink/10 text-ink-muted">
                  <tr>
                    <th scope="col" class="px-4 py-3 font-medium">Persona</th>
                    <th scope="col" class="px-4 py-3 font-medium">Rol</th>
                    <th scope="col" class="px-4 py-3 font-medium">Estado</th>
                    <th scope="col" class="px-4 py-3 font-medium">Último acceso</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-ink/10">
                  @for (user of data.items; track user.id) {
                    <tr>
                      <th scope="row" class="px-4 py-3 font-normal">
                        <a [routerLink]="['/usuarios', user.id]" class="link">{{
                          user.fullName
                        }}</a>
                        <span class="block text-ink-muted"
                          >{{ user.username }} · {{ user.email }}</span
                        >
                      </th>
                      <td class="px-4 py-3">{{ user.roleName }}</td>
                      <td class="px-4 py-3">
                        {{
                          !user.enabled
                            ? 'Desactivado'
                            : user.mustChangePassword
                              ? 'Contraseña temporal'
                              : 'Activo'
                        }}
                      </td>
                      <td class="px-4 py-3 whitespace-nowrap">
                        {{ (user.lastLoginAt | date) ?? 'Nunca' }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <spa-pagination [data]="data" (moved)="page.set($event)" />
          } @else {
            <p class="card" role="status">No hay usuarios que coincidan con «{{ query() }}».</p>
          }
        }
      }
    </div>
  `,
})
export class UsersPage {
  protected readonly session = inject(Session);
  protected readonly query = signal('');
  /** Cada búsqueda nueva empieza en la primera página. */
  protected readonly page = linkedSignal({ source: this.query, computation: () => 0 });
  protected readonly users = httpResource<Page<User>>(() => ({
    url: `${ADMIN}/users`,
    params: { q: this.query(), page: this.page() },
  }));

  protected search(event: Event, value: string): void {
    event.preventDefault();
    this.query.set(value.trim());
  }
}
