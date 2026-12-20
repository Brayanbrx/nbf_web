import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Modal, Submission, TextField, requiredText } from 'shared';
import { ADMIN, AdminApi, Permission, Role } from '../../core/api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { PermissionPicker } from './permission-picker';

@Component({
  selector: 'spa-role-page',
  imports: [ReactiveFormsModule, RouterLink, TextField, Modal, LoadState, PermissionPicker],
  template: `
    <a routerLink="/roles" class="btn-link">← Roles</a>
    <spa-load-state [resource]="resource" />
    @if (role(); as r) {
      <h1 class="text-2xl font-semibold">{{ r.name }}</h1>
      <p class="mt-1 text-ink-muted">
        {{ r.userCount }} {{ r.userCount === 1 ? 'usuario' : 'usuarios' }} con este rol
        @if (!r.enabled) {
          · Desactivado
        }
      </p>
      @if (r.protectedRole) {
        <p class="alert alert-info mt-4 max-w-3xl">
          Este rol siempre tiene todos los permisos del sistema y no se puede cambiar ni eliminar.
        </p>
      }
      <p role="status" [class]="notice() ? 'alert alert-success mt-4 max-w-3xl' : ''">
        {{ notice() }}
      </p>
      @if (problem(); as error) {
        <div class="alert alert-error mt-4 max-w-3xl" role="alert">
          <p>{{ error.detail }}</p>
          @if (error.code === 'STALE_VERSION') {
            <button type="button" class="btn-link" (click)="reload()">Recargar datos</button>
          }
        </div>
      }

      <div class="mt-6 max-w-3xl space-y-6">
        @if (!r.protectedRole && session.has('roles.update')) {
          <form
            [formGroup]="form"
            (ngSubmit)="saveDetails($event, r)"
            novalidate
            class="card space-y-4"
          >
            <h2 class="font-semibold">Datos</h2>
            <sps-text-field label="Nombre" [control]="form.controls.name" />
            <sps-text-field
              label="Descripción"
              [optional]="true"
              [control]="form.controls.description"
            />
            <label class="flex min-h-11 items-center gap-3">
              <input type="checkbox" class="size-5 accent-primary" formControlName="enabled" />
              <span>
                Rol activo
                <span class="block text-sm text-ink-muted"
                  >Si lo desactivas, sus usuarios pierden todos los permisos.</span
                >
              </span>
            </label>
            <button class="btn btn-primary" [disabled]="saving.pending()">Guardar datos</button>
          </form>
        }

        <section class="card" aria-labelledby="permisos">
          <h2 id="permisos" class="mb-4 font-semibold">Permisos</h2>
          @if (session.has('permissions.read')) {
            <spa-load-state [resource]="catalog" />
            @if (catalog.hasValue()) {
              <spa-permission-picker
                [catalog]="catalog.value() ?? []"
                [readonly]="!canChoose()"
                [(selected)]="selected"
              />
              @if (canChoose()) {
                <button
                  type="button"
                  class="btn btn-primary mt-6"
                  [disabled]="!hasChanges()"
                  (click)="asking.set('permissions')"
                >
                  Revisar y guardar
                </button>
              }
            }
          } @else {
            <ul class="list-disc pl-5">
              @for (code of r.permissions; track code) {
                <li>{{ code }}</li>
              } @empty {
                <li>Sin permisos</li>
              }
            </ul>
          }
        </section>

        @if (!r.protectedRole && session.has('roles.delete')) {
          <section class="card" aria-labelledby="eliminar">
            <h2 id="eliminar" class="font-semibold">Eliminar rol</h2>
            @if (r.userCount) {
              <p class="mt-2 text-ink-muted">
                Tiene usuarios. Asígnales otro rol antes de eliminarlo.
              </p>
            } @else {
              <button type="button" class="btn btn-danger mt-4" (click)="asking.set('delete')">
                Eliminar rol
              </button>
            }
          </section>
        }
      </div>

      @if (asking() === 'permissions') {
        <sps-modal heading="¿Guardar estos permisos?" (dismissed)="asking.set(null)">
          @if (changes().added.length) {
            <p class="font-medium">Se añaden</p>
            <ul class="list-disc pl-5">
              @for (name of changes().added; track name) {
                <li>{{ name }}</li>
              }
            </ul>
          }
          @if (changes().removed.length) {
            <p class="font-medium">Se quitan</p>
            <ul class="list-disc pl-5">
              @for (name of changes().removed; track name) {
                <li>{{ name }}</li>
              }
            </ul>
          }
          <p class="text-sm text-ink-muted">
            Afecta de inmediato a {{ r.userCount }}
            {{ r.userCount === 1 ? 'usuario' : 'usuarios' }}.
          </p>
          <div class="flex flex-wrap justify-end gap-2">
            <button type="button" class="btn btn-secondary" (click)="asking.set(null)">
              Cancelar
            </button>
            <button
              type="button"
              class="btn btn-primary"
              [disabled]="saving.pending()"
              (click)="savePermissions(r)"
            >
              Guardar permisos
            </button>
          </div>
        </sps-modal>
      } @else if (asking() === 'delete') {
        <sps-modal heading="¿Eliminar este rol?" (dismissed)="asking.set(null)">
          <p>Se eliminará «{{ r.name }}». Esta acción no se puede deshacer.</p>
          <div class="flex flex-wrap justify-end gap-2">
            <button type="button" class="btn btn-secondary" (click)="asking.set(null)">
              Cancelar
            </button>
            <button
              type="button"
              class="btn btn-danger"
              [disabled]="saving.pending()"
              (click)="remove(r)"
            >
              Eliminar rol
            </button>
          </div>
        </sps-modal>
      }
    }
  `,
})
export class RolePage {
  readonly id = input.required<string>();

  protected readonly session = inject(Session);
  private readonly api = inject(AdminApi);
  private readonly router = inject(Router);

  protected readonly resource = httpResource<Role>(
    () => `${ADMIN}/roles/${encodeURIComponent(this.id())}`,
  );
  protected readonly role = computed(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );
  protected readonly catalog = httpResource<Permission[]>(() =>
    this.session.has('permissions.read') ? `${ADMIN}/permissions` : undefined,
  );
  protected readonly canChoose = computed(
    () => this.session.has('roles.assign_permissions') && this.role()?.protectedRole === false,
  );
  /** Parte de lo guardado y vuelve a ello cuando cambia el rol. */
  protected readonly selected = linkedSignal<ReadonlySet<string>>(
    () => new Set(this.role()?.permissions),
  );
  protected readonly changes = computed(() => {
    const saved = new Set(this.role()?.permissions);
    const catalog = (this.catalog.hasValue() && this.catalog.value()) || [];
    const describe = (include: (code: string) => boolean) =>
      catalog.filter((p) => include(p.code)).map((p) => `${p.module}: ${p.description}`);
    return {
      added: describe((code) => this.selected().has(code) && !saved.has(code)),
      removed: describe((code) => !this.selected().has(code) && saved.has(code)),
    };
  });
  protected readonly hasChanges = computed(
    () => this.changes().added.length + this.changes().removed.length > 0,
  );

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [requiredText, Validators.maxLength(80)]],
    description: ['', Validators.maxLength(300)],
    enabled: [true],
  });
  protected readonly saving = new Submission();
  protected readonly problem = this.saving.problem;
  protected readonly notice = signal('');
  protected readonly asking = signal<'permissions' | 'delete' | null>(null);

  constructor() {
    effect(() => {
      const role = this.role();
      if (role) {
        this.form.reset({
          name: role.name,
          description: role.description ?? '',
          enabled: role.enabled,
        });
      }
    });
  }

  protected reload(): void {
    this.notice.set('');
    this.saving.clear();
    this.resource.reload();
  }

  protected async saveDetails(event: Event, role: Role): Promise<void> {
    this.notice.set('');
    const unsaved = this.selected();
    await this.saving.submit(event, this.form, async () => {
      this.resource.set(await this.api.updateRole(role, this.form.getRawValue()));
      // Guardar los datos no descarta los permisos marcados que aún no se guardaron.
      this.selected.set(unsaved);
      this.notice.set('Datos guardados.');
    });
  }

  protected async savePermissions(role: Role): Promise<void> {
    this.notice.set('');
    await this.saving.run(async () => {
      this.resource.set(await this.api.setRolePermissions(role, [...this.selected()]));
      this.notice.set('Permisos guardados.');
      // Si es el rol propio, el menú debe reflejarlo.
      await this.session.refresh();
    });
    this.asking.set(null);
  }

  protected async remove(role: Role): Promise<void> {
    this.notice.set('');
    const removed = await this.saving.run(() => this.api.deleteRole(role));
    this.asking.set(null);
    if (removed) {
      await this.router.navigateByUrl('/roles');
    }
  }
}
