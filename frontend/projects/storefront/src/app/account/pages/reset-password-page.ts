import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  NEW_PASSWORD_HINT,
  NEW_PASSWORD_VALIDATORS,
  Submission,
  TextField,
  matchValidator,
} from 'shared';
import { Account } from '../account';
import { AccountLayout } from '../account-layout';
import { takeLinkToken } from '../link-token';

@Component({
  selector: 'sp-reset-password-page',
  imports: [AccountLayout, ReactiveFormsModule, RouterLink, TextField],
  template: `
    @if (changed()) {
      <sp-account-layout heading="Contraseña cambiada">
        <p role="status">
          Ya puedes entrar con tu contraseña nueva. Cerramos las sesiones que estaban abiertas.
        </p>
        <a routerLink="/iniciar-sesion" class="btn btn-primary mt-6 w-full">Iniciar sesión</a>
      </sp-account-layout>
    } @else if (token && submission.problem()?.code !== 'TOKEN_INVALID') {
      <sp-account-layout heading="Elige una contraseña nueva">
        <form [formGroup]="form" (ngSubmit)="submit($event, token)" novalidate class="space-y-4">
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
          <button class="btn btn-primary w-full" [disabled]="submission.pending()">
            {{ submission.pending() ? 'Guardando…' : 'Cambiar contraseña' }}
          </button>
        </form>
      </sp-account-layout>
    } @else {
      <sp-account-layout heading="Este enlace no sirve">
        <p role="alert">El enlace no es válido, ya se usó o venció.</p>
        <a routerLink="/recuperar-contrasena" class="btn btn-primary mt-6 w-full"
          >Pedir otro enlace</a
        >
      </sp-account-layout>
    }
  `,
})
export class ResetPasswordPage {
  protected readonly token = takeLinkToken();
  protected readonly passwordHint = NEW_PASSWORD_HINT;
  protected readonly form = inject(NonNullableFormBuilder).group(
    { newPassword: ['', NEW_PASSWORD_VALIDATORS], confirmation: ['', Validators.required] },
    { validators: matchValidator('newPassword', 'confirmation') },
  );
  protected readonly submission = new Submission();
  protected readonly changed = signal(false);
  private readonly account = inject(Account);

  protected async submit(event: Event, token: string): Promise<void> {
    const { newPassword } = this.form.getRawValue();
    this.changed.set(
      await this.submission.submit(event, this.form, () =>
        this.account.resetPassword(token, newPassword),
      ),
    );
  }
}
