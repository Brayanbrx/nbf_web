import { httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ADMIN, Role } from '../../core/api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';

@Component({
  selector: 'spa-roles-page',
  imports: [RouterLink, LoadState],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold">Roles</h1>
      @if (session.has('roles.create')) {
        <a routerLink="/roles/nuevo" class="btn btn-primary">Nuevo rol</a>
      }
    </div>
    <p class="mt-1 text-ink-muted">
      Cada usuario tiene un rol. El rol decide qué puede ver y hacer.
    </p>
    <div class="mt-6">
      <spa-load-state [resource]="roles" />
      @if (roles.hasValue()) {
        <ul class="divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10">
          @for (role of roles.value(); track role.id) {
            <li class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-4">
              <div class="min-w-0">
                <a [routerLink]="['/roles', role.id]" class="link">{{ role.name }}</a>
                @if (role.protectedRole) {
                  <span class="ml-2 text-sm text-ink-muted">Protegido</span>
                } @else if (!role.enabled) {
                  <span class="ml-2 text-sm text-ink-muted">Desactivado</span>
                }
                @if (role.description) {
                  <p class="text-sm text-ink-muted">{{ role.description }}</p>
                }
              </div>
              <p class="text-sm text-ink-muted">
                {{ role.permissions.length }}
                {{ role.permissions.length === 1 ? 'permiso' : 'permisos' }} · {{ role.userCount }}
                {{ role.userCount === 1 ? 'usuario' : 'usuarios' }}
              </p>
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class RolesPage {
  protected readonly session = inject(Session);
  protected readonly roles = httpResource<Role[]>(() => `${ADMIN}/roles`);
}
