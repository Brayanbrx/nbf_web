import { Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Submission, TextField, requiredText } from 'shared';
import { Account } from '../account';
import { AccountLayout } from '../account-layout';
import { ResendVerification } from '../resend-verification';

@Component({
  selector: 'sp-login-page',
  imports: [AccountLayout, ReactiveFormsModule, RouterLink, TextField, ResendVerification],
  template: `
    <sp-account-layout heading="Iniciar sesión">
      <form [formGroup]="form" (ngSubmit)="submit($event)" novalidate class="space-y-4">
        <sps-text-field
          label="Correo"
          type="email"
          autocomplete="username"
          [control]="form.controls.email"
        />
        <sps-text-field
          label="Contraseña"
          type="password"
          autocomplete="current-password"
          [control]="form.controls.password"
        />
        @if (submission.problem(); as problem) {
          <p class="alert alert-error" role="alert">{{ problem.detail }}</p>
        }
        <button class="btn btn-primary w-full" [disabled]="submission.pending()">
          {{ submission.pending() ? 'Entrando…' : 'Iniciar sesión' }}
        </button>
      </form>
      @if (submission.problem()?.code === 'EMAIL_NOT_VERIFIED') {
        <sp-resend-verification class="mt-4 block" [email]="attemptedEmail()" />
      }
      <p class="mt-6">
        <a routerLink="/recuperar-contrasena" class="link">Olvidé mi contraseña</a>
      </p>
      <p class="mt-3">¿No tienes cuenta? <a routerLink="/registro" class="link">Crear cuenta</a></p>
    </sp-account-layout>
  `,
})
export class LoginPage {
  /** Ruta interna a la que vuelve después de entrar. */
  readonly volver = input<string>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [requiredText, Validators.email]],
    password: ['', Validators.required],
  });
  protected readonly submission = new Submission();
  protected readonly attemptedEmail = signal('');
  private readonly account = inject(Account);
  private readonly router = inject(Router);

  protected async submit(event: Event): Promise<void> {
    const { email, password } = this.form.getRawValue();
    this.attemptedEmail.set(email);
    if (await this.submission.submit(event, this.form, () => this.account.login(email, password))) {
      const target = this.volver();
      await this.router.navigateByUrl(
        target && /^\/(?![/\\])/.test(target) ? target : '/mi-cuenta',
      );
    }
  }
}
