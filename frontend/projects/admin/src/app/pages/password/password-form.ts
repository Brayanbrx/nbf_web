import { Component, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  NEW_PASSWORD_HINT,
  NEW_PASSWORD_VALIDATORS,
  Submission,
  TextField,
  matchValidator,
} from 'shared';
import { Session } from '../../core/session';

@Component({
  selector: 'spa-password-form',
  imports: [ReactiveFormsModule, TextField],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit($event)" novalidate class="space-y-4">
      <sps-text-field
        [label]="currentLabel()"
        type="password"
        autocomplete="current-password"
        [control]="form.controls.currentPassword"
      />
      <sps-text-field
        label="Contraseña nueva"
        type="password"
        autocomplete="new-password"
        [hint]="hint"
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
        {{ submission.pending() ? 'Guardando…' : 'Cambiar contraseña' }}
      </button>
    </form>
  `,
})
export class PasswordForm {
  readonly currentLabel = input('Contraseña actual');
  readonly changed = output<void>();

  protected readonly hint = NEW_PASSWORD_HINT;
  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      currentPassword: ['', Validators.required],
      newPassword: ['', NEW_PASSWORD_VALIDATORS],
      confirmation: ['', Validators.required],
    },
    { validators: matchValidator('newPassword', 'confirmation') },
  );
  protected readonly submission = new Submission();
  private readonly session = inject(Session);

  protected async submit(event: Event): Promise<void> {
    const { currentPassword, newPassword } = this.form.getRawValue();
    const change = () => this.session.changePassword(currentPassword, newPassword);
    if (await this.submission.submit(event, this.form, change)) {
      this.form.reset();
      this.changed.emit();
    }
  }
}
