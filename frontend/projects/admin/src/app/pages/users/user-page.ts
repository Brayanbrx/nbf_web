import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Modal, SelectField, Submission, TextField, requiredText } from 'shared';
import { ADMIN, AdminApi, User, UserWithPassword } from '../../core/api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { assignableRoles } from './role-options';
import { TemporaryPasswordDialog } from './temporary-password-dialog';

type Action = 'disable' | 'reset' | 'revoke';

const CONFIRMATIONS: Record<Action, { title: string; text: string; button: string }> = {
  disable: {
    title: '¿Desactivar este usuario?',
    text: 'Se cerrarán sus sesiones y no podrá entrar hasta que lo actives de nuevo.',
    button: 'Desactivar',
  },
  reset: {
    title: '¿Restablecer su contraseña?',
    text: 'La contraseña actual dejará de funcionar, se cerrarán sus sesiones y verás una temporal.',
    button: 'Restablecer contraseña',
  },
  revoke: {
    title: '¿Cerrar todas sus sesiones?',
    text: 'Tendrá que volver a iniciar sesión en todos sus equipos. Su contraseña no cambia.',
    button: 'Cerrar sesiones',
  },
};

@Component({
  selector: 'spa-user-page',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    TextField,
    SelectField,
    Modal,
    LoadState,
    TemporaryPasswordDialog,
  ],
  template: `
    <a routerLink="/usuarios" class="btn-link">← Usuarios</a>
    <spa-load-state [resource]="resource" />
    @if (user(); as u) {
      <h1 class="text-2xl font-semibold">{{ u.fullName }}</h1>
      <p class="mt-1 text-ink-muted">
        {{ u.username }} · {{ u.enabled ? 'Activo' : 'Desactivado' }} · Último acceso:
        {{ (u.lastLoginAt | date) ?? 'nunca' }}
      </p>
      <p role="status" [class]="notice() ? 'alert alert-success mt-4 max-w-2xl' : ''">
        {{ notice() }}
      </p>
      @if (problem(); as error) {
        <div class="alert alert-error mt-4 max-w-2xl" role="alert">
          <p>{{ error.detail }}</p>
          @if (error.code === 'STALE_VERSION') {
            <button type="button" class="btn-link" (click)="reload()">Recargar datos</button>
          }
        </div>
      }

      <div class="mt-6 grid max-w-4xl gap-6 lg:grid-cols-2">
        <form
          [formGroup]="details"
          (ngSubmit)="saveDetails($event, u)"
          novalidate
          class="card space-y-4"
        >
          <h2 class="font-semibold">Datos</h2>
          <sps-text-field label="Nombre completo" [control]="details.controls.fullName" />
          <sps-text-field label="Correo" type="email" [control]="details.controls.email" />
          @if (session.has('users.update')) {
            <button class="btn btn-primary" [disabled]="saving.pending()">Guardar datos</button>
          }
        </form>

        <div class="card space-y-4">
          <h2 class="font-semibold">Rol</h2>
          @if (isSelf()) {
            <p>{{ u.roleName }}</p>
            <p class="text-sm text-ink-muted">No puedes cambiar tu propio rol ni tu estado.</p>
          } @else if (session.has('users.assign_role', 'roles.read')) {
            <form
              [formGroup]="roleForm"
              (ngSubmit)="saveRole($event, u)"
              novalidate
              class="space-y-4"
            >
              <sps-select-field
                label="Rol asignado"
                [hint]="'Actual: ' + u.roleName + '. El cambio se aplica de inmediato.'"
                [options]="assignable.options()"
                [control]="roleForm.controls.roleId"
              />
              @if (needsPassword()) {
                <sps-text-field
                  label="Tu contraseña"
                  type="password"
                  autocomplete="current-password"
                  hint="Confírmala para dar acceso completo al sistema."
                  [control]="roleForm.controls.currentPassword"
                />
              }
              <button class="btn btn-primary" [disabled]="savingRole.pending()">Cambiar rol</button>
            </form>
          } @else {
            <p>{{ u.roleName }}</p>
          }
        </div>

        @if (!isSelf() && (session.has('users.disable') || session.has('users.reset_password'))) {
          <section class="card lg:col-span-2" aria-labelledby="acceso">
            <h2 id="acceso" class="font-semibold">Acceso</h2>
            <div class="mt-4 flex flex-wrap gap-2">
              @if (session.has('users.reset_password')) {
                <button type="button" class="btn btn-secondary" (click)="ask('reset')">
                  Restablecer contraseña
                </button>
              }
              @if (session.has('users.disable')) {
                <button type="button" class="btn btn-secondary" (click)="ask('revoke')">
                  Cerrar sus sesiones
                </button>
                @if (u.enabled) {
                  <button type="button" class="btn btn-danger" (click)="ask('disable')">
                    Desactivar usuario
                  </button>
                } @else {
                  <button
                    type="button"
                    class="btn btn-primary"
                    [disabled]="acting.pending()"
                    (click)="enable(u)"
                  >
                    Activar usuario
                  </button>
                }
              }
            </div>
          </section>
        }
      </div>

      @if (confirmation(); as ask) {
        <sps-modal [heading]="ask.title" (dismissed)="asking.set(null)">
          <p>{{ ask.text }}</p>
          <div class="flex flex-wrap justify-end gap-2">
            <button type="button" class="btn btn-secondary" (click)="asking.set(null)">
              Cancelar
            </button>
            <button
              type="button"
              class="btn btn-danger"
              [disabled]="acting.pending()"
              (click)="confirm(u)"
            >
              {{ ask.button }}
            </button>
          </div>
        </sps-modal>
      }
    }
    @if (temporary(); as result) {
      <spa-temporary-password-dialog [result]="result" (closed)="temporary.set(null)" />
    }
  `,
})
export class UserPage {
  readonly id = input.required<string>();

  protected readonly session = inject(Session);
  private readonly api = inject(AdminApi);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly resource = httpResource<User>(
    () => `${ADMIN}/users/${encodeURIComponent(this.id())}`,
  );
  protected readonly user = computed(() =>
    this.resource.hasValue() ? this.resource.value() : undefined,
  );
  protected readonly isSelf = computed(() => this.user()?.id === this.session.profile()?.id);

  protected readonly details = this.fb.group({
    fullName: ['', [requiredText, Validators.maxLength(120)]],
    email: ['', [requiredText, Validators.email, Validators.maxLength(254)]],
  });
  protected readonly roleForm = this.fb.group({
    roleId: ['', Validators.required],
    currentPassword: [''],
  });
  protected readonly assignable = assignableRoles();
  private readonly roleId = toSignal(this.roleForm.controls.roleId.valueChanges, {
    initialValue: '',
  });
  protected readonly needsPassword = computed(
    () => this.assignable.isProtected(this.roleId()) && this.roleId() !== this.user()?.roleId,
  );

  protected readonly saving = new Submission();
  protected readonly savingRole = new Submission();
  protected readonly acting = new Submission();
  protected readonly problem = computed(
    () => this.saving.problem() ?? this.savingRole.problem() ?? this.acting.problem(),
  );
  protected readonly notice = signal('');
  protected readonly asking = signal<Action | null>(null);
  protected readonly confirmation = computed(() => {
    const action = this.asking();
    return action && CONFIRMATIONS[action];
  });
  protected readonly temporary = signal<UserWithPassword | null>(null);

  constructor() {
    effect(() => {
      const user = this.user();
      if (user) {
        this.details.reset({ fullName: user.fullName, email: user.email });
        this.roleForm.reset({ roleId: user.roleId });
      }
    });
    effect(() =>
      this.session.has('users.update') ? this.details.enable() : this.details.disable(),
    );
  }

  protected reload(): void {
    this.begin();
    this.resource.reload();
  }

  protected async saveDetails(event: Event, user: User): Promise<void> {
    this.begin();
    const { fullName, email } = this.details.getRawValue();
    await this.saving.submit(event, this.details, async () => {
      this.update(await this.api.updateUser(user, fullName, email), 'Datos guardados.');
    });
  }

  protected async saveRole(event: Event, user: User): Promise<void> {
    this.begin();
    const { roleId, currentPassword } = this.roleForm.getRawValue();
    if (roleId === user.roleId) {
      this.notice.set('Ya tiene ese rol.');
      return;
    }
    await this.savingRole.submit(event, this.roleForm, async () => {
      const password = this.needsPassword() ? currentPassword : null;
      this.update(await this.api.assignRole(user, roleId, password), 'Rol cambiado.');
    });
  }

  protected ask(action: Action): void {
    this.begin();
    this.asking.set(action);
  }

  protected async enable(user: User): Promise<void> {
    this.begin();
    await this.acting.run(async () =>
      this.update(await this.api.setUserEnabled(user, true), 'Usuario activado.'),
    );
  }

  protected async confirm(user: User): Promise<void> {
    const action = this.asking();
    await this.acting.run(async () => {
      if (action === 'disable') {
        this.update(await this.api.setUserEnabled(user, false), 'Usuario desactivado.');
      } else if (action === 'reset') {
        const result = await this.api.resetPassword(user);
        this.update(result.user, 'Contraseña restablecida.');
        this.temporary.set(result);
      } else if (action === 'revoke') {
        await this.api.revokeSessions(user);
        this.notice.set('Sesiones cerradas.');
        this.resource.reload();
      }
    });
    this.asking.set(null);
  }

  private begin(): void {
    this.notice.set('');
    [this.saving, this.savingRole, this.acting].forEach((submission) => submission.clear());
  }

  private update(user: User, notice: string): void {
    this.resource.set(user);
    this.notice.set(notice);
  }
}
