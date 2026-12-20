import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SelectField, Submission, TextField, requiredText } from 'shared';
import { AdminApi, UserWithPassword } from '../../core/api';
import { LoadState } from '../../layout/load-state';
import { assignableRoles } from './role-options';
import { TemporaryPasswordDialog } from './temporary-password-dialog';

@Component({
  selector: 'spa-user-create-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TextField,
    SelectField,
    LoadState,
    TemporaryPasswordDialog,
  ],
  template: `
    <a routerLink="/usuarios" class="btn-link">← Usuarios</a>
    <h1 class="text-2xl font-semibold">Nuevo usuario</h1>
    <p class="mt-1 text-ink-muted">Se generará una contraseña temporal para el primer acceso.</p>
    <form
      [formGroup]="form"
      (ngSubmit)="submit($event)"
      novalidate
      class="card mt-6 max-w-lg space-y-4"
    >
      <sps-text-field label="Nombre completo" [control]="form.controls.fullName" />
      <sps-text-field
        label="Usuario"
        hint="De 3 a 50 letras, números, puntos o guiones."
        patternError="Usa de 3 a 50 letras, números, puntos o guiones."
        [control]="form.controls.username"
      />
      <sps-text-field label="Correo" type="email" [control]="form.controls.email" />
      <spa-load-state [resource]="assignable.roles" />
      <sps-select-field
        label="Rol"
        hint="Aparecen los roles activos que puedes conceder."
        [options]="assignable.options()"
        [control]="form.controls.roleId"
      />
      @if (needsPassword()) {
        <sps-text-field
          label="Tu contraseña"
          type="password"
          autocomplete="current-password"
          hint="Confírmala para dar acceso completo al sistema."
          [control]="form.controls.currentPassword"
        />
      }
      @if (submission.problem(); as problem) {
        <p class="alert alert-error" role="alert">{{ problem.detail }}</p>
      }
      <button class="btn btn-primary" [disabled]="submission.pending()">
        {{ submission.pending() ? 'Creando…' : 'Crear usuario' }}
      </button>
    </form>
    @if (created(); as result) {
      <spa-temporary-password-dialog
        [result]="result"
        (closed)="router.navigate(['/usuarios', result.user.id])"
      />
    }
  `,
})
export class UserCreatePage {
  protected readonly form = inject(NonNullableFormBuilder).group({
    fullName: ['', [requiredText, Validators.maxLength(120)]],
    username: ['', [requiredText, Validators.pattern(/^[A-Za-z0-9][A-Za-z0-9._-]{2,49}$/)]],
    email: ['', [requiredText, Validators.email, Validators.maxLength(254)]],
    roleId: ['', Validators.required],
    currentPassword: [''],
  });
  protected readonly submission = new Submission();
  protected readonly assignable = assignableRoles();
  protected readonly created = signal<UserWithPassword | null>(null);
  protected readonly router = inject(Router);
  private readonly api = inject(AdminApi);
  private readonly roleId = toSignal(this.form.controls.roleId.valueChanges, { initialValue: '' });
  protected readonly needsPassword = computed(() => this.assignable.isProtected(this.roleId()));

  protected async submit(event: Event): Promise<void> {
    await this.submission.submit(event, this.form, async () => {
      const value = this.form.getRawValue();
      this.created.set(
        await this.api.createUser({
          ...value,
          currentPassword: this.needsPassword() ? value.currentPassword : null,
        }),
      );
    });
  }
}
