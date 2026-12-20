import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Submission, TextField, requiredText } from 'shared';
import { Account } from '../account';
import { AccountLayout } from '../account-layout';

@Component({
  selector: 'sp-forgot-password-page',
  imports: [AccountLayout, ReactiveFormsModule, RouterLink, TextField],
  template: `
    <sp-account-layout [heading]="sentTo() ? 'Revisa tu correo' : 'Recuperar contraseña'">
      @if (sentTo(); as email) {
        <p role="status">
          Si hay una cuenta con <strong class="break-all">{{ email }}</strong>, te enviamos un
          enlace para elegir una contraseña nueva. Vale 30 minutos.
        </p>
        <button type="button" class="btn-link mt-4" (click)="sentTo.set(null)">
          Usar otro correo o pedir otro enlace
        </button>
      } @else {
        <p class="mb-6 text-ink-muted">Escribe el correo de tu cuenta y te enviaremos un enlace.</p>
        <form [formGroup]="form" (ngSubmit)="submit($event)" novalidate class="space-y-4">
          <sps-text-field
            label="Correo"
            type="email"
            autocomplete="email"
            [control]="form.controls.email"
          />
          @if (submission.problem(); as problem) {
            <p class="alert alert-error" role="alert">{{ problem.detail }}</p>
          }
          <button class="btn btn-primary w-full" [disabled]="submission.pending()">
            {{ submission.pending() ? 'Enviando…' : 'Enviar enlace' }}
          </button>
        </form>
      }
      <p class="mt-6"><a routerLink="/iniciar-sesion" class="link">Volver a iniciar sesión</a></p>
    </sp-account-layout>
  `,
})
export class ForgotPasswordPage {
  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [requiredText, Validators.email, Validators.maxLength(254)]],
  });
  protected readonly submission = new Submission();
  protected readonly sentTo = signal<string | null>(null);
  private readonly account = inject(Account);

  protected async submit(event: Event): Promise<void> {
    const { email } = this.form.getRawValue();
    if (await this.submission.submit(event, this.form, () => this.account.forgotPassword(email))) {
      this.sentTo.set(email.trim());
    }
  }
}
