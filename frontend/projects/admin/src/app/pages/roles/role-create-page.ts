import { httpResource } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Submission, TextField, requiredText } from 'shared';
import { ADMIN, AdminApi, Permission } from '../../core/api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { PermissionPicker } from './permission-picker';

@Component({
  selector: 'spa-role-create-page',
  imports: [ReactiveFormsModule, RouterLink, TextField, LoadState, PermissionPicker],
  template: `
    <a routerLink="/roles" class="btn-link">← Roles</a>
    <h1 class="text-2xl font-semibold">Nuevo rol</h1>
    <form
      [formGroup]="form"
      (ngSubmit)="submit($event)"
      novalidate
      class="mt-6 max-w-3xl space-y-6"
    >
      <div class="card space-y-4">
        <sps-text-field
          label="Nombre"
          hint="Por ejemplo, Editor de catálogo."
          [control]="form.controls.name"
        />
        <sps-text-field
          label="Descripción"
          [optional]="true"
          [control]="form.controls.description"
        />
      </div>
      @if (canChoose) {
        <section class="card" aria-labelledby="permisos">
          <h2 id="permisos" class="mb-4 font-semibold">Permisos</h2>
          <spa-load-state [resource]="catalog" />
          @if (catalog.hasValue()) {
            <spa-permission-picker [catalog]="catalog.value() ?? []" [(selected)]="selected" />
          }
        </section>
      } @else {
        <p class="alert alert-info">El rol se creará sin permisos: no puedes asignarlos.</p>
      }
      @if (submission.problem(); as problem) {
        <p class="alert alert-error" role="alert">{{ problem.detail }}</p>
      }
      <button class="btn btn-primary" [disabled]="submission.pending()">
        {{ submission.pending() ? 'Creando…' : 'Crear rol' }}
      </button>
    </form>
  `,
})
export class RoleCreatePage {
  protected readonly canChoose = inject(Session).has(
    'roles.assign_permissions',
    'permissions.read',
  );
  protected readonly catalog = httpResource<Permission[]>(() =>
    this.canChoose ? `${ADMIN}/permissions` : undefined,
  );
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [requiredText, Validators.maxLength(80)]],
    description: ['', Validators.maxLength(300)],
  });
  protected readonly submission = new Submission();
  private readonly api = inject(AdminApi);
  private readonly router = inject(Router);

  protected async submit(event: Event): Promise<void> {
    await this.submission.submit(event, this.form, async () => {
      const role = await this.api.createRole({
        ...this.form.getRawValue(),
        permissions: [...this.selected()],
      });
      await this.router.navigate(['/roles', role.id]);
    });
  }
}
