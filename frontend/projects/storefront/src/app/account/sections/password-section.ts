import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  NEW_PASSWORD_HINT,
  NEW_PASSWORD_VALIDATORS,
  Submission,
  TextField,
  matchValidator,
} from 'shared';
import { Account } from '../account';

@Component({
  selector: 'sp-password-section',
  host: { class: 'block' },
  imports: [ReactiveFormsModule, TextField],
  template: `
    <section aria-labelledby="contrasena" class="border-t border-ink/10 pt-6">
      <h2 id="contrasena" class="text-xl font-semibold">Contraseña</h2>
      <p class="mt-1 text-ink-muted">
        Al cambiarla se cierran las sesiones de tus otros dispositivos.
      </p>
      <form
        [formGroup]="form"
        (ngSubmit)="submit($event)"
        novalidate
        class="mt-4 max-w-md space-y-4"
      >
        <sps-text-field
          label="Contraseña actual"
          type="password"
          autocomplete="current-password"
          [control]="form.controls.currentPassword"
        />
        <sps-text-field
          label="Contraseña nueva"
          type="password"
          autocomplete="new-password"
          [hint]="passwordHint"
          [control]="form.controls.newPassword"
        />
        <sps-text-field
          label="Repite la contraseña nueva"
          type="password"
          autocomplete="new-password"
          [control]="form.controls.confirmation"
        />
        @if (submission.problem(); as problem) {
          <p class="alert alert-error" role="alert">{{ problem.detail }}</p>
        }
        <button class="btn btn-primary" [disabled]="submission.pending()">
          Cambiar contraseña
        </button>
        <p role="status" class="text-sm text-success">
          {{ saved() ? 'Contraseña cambiada.' : '' }}
        </p>
      </form>
    </section>
  `,
})
export class PasswordSection {
  protected readonly passwordHint = NEW_PASSWORD_HINT;
  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      currentPassword: ['', Validators.required],
      newPassword: ['', NEW_PASSWORD_VALIDATORS],
      confirmation: ['', Validators.required],
    },
    { validators: matchValidator('newPassword', 'confirmation') },
  );
  protected readonly submission = new Submission();
  protected readonly saved = signal(false);
  private readonly account = inject(Account);

  protected async submit(event: Event): Promise<void> {
    this.saved.set(false);
    const { currentPassword, newPassword } = this.form.getRawValue();
    const change = () => this.account.changePassword(currentPassword, newPassword);
    if (await this.submission.submit(event, this.form, change)) {
      this.form.reset();
      this.saved.set(true);
    }
  }
}
