import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  NEW_PASSWORD_HINT,
  NEW_PASSWORD_VALIDATORS,
  Submission,
  TextField,
  requiredText,
} from 'shared';
import { Account } from '../account';
import { AccountLayout } from '../account-layout';
import { ResendVerification } from '../resend-verification';

@Component({
  selector: 'sp-register-page',
  imports: [AccountLayout, ReactiveFormsModule, RouterLink, TextField, ResendVerification],
  template: `
    @if (sentTo(); as email) {
      <sp-account-layout heading="Revisa tu correo">
        <div role="status">
          <p>
            Si <strong class="break-all">{{ email }}</strong> puede usarse para una cuenta nueva, te
            enviamos un enlace para confirmarla. Vale 24 horas.
          </p>
          <p class="mt-3 text-ink-muted">
            ¿No llega? Mira en correo no deseado o pide otro enlace.
          </p>
        </div>
        <sp-resend-verification class="mt-4 block" [email]="email" />
        <p class="mt-4">
          <a routerLink="/iniciar-sesion" class="link">Ya lo confirmé: iniciar sesión</a>
        </p>
      </sp-account-layout>
    } @else {
      <sp-account-layout heading="Crear cuenta">
        <p class="mb-6 text-ink-muted">
          Guarda tus datos y direcciones para próximas compras. Es opcional: también podrás comprar
          sin cuenta.
        </p>
        <form [formGroup]="form" (ngSubmit)="submit($event)" novalidate class="space-y-4">
          <sps-text-field label="Nombre" autocomplete="name" [control]="form.controls.name" />
          <sps-text-field
            label="Correo"
            type="email"
            autocomplete="email"
            [control]="form.controls.email"
          />
          <sps-text-field
            label="Contraseña"
            type="password"
            autocomplete="new-password"
            [hint]="passwordHint"
            [control]="form.controls.password"
          />
          @if (submission.problem(); as problem) {
            <p class="alert alert-error" role="alert">{{ problem.detail }}</p>
          }
          <button class="btn btn-primary w-full" [disabled]="submission.pending()">
            {{ submission.pending() ? 'Creando…' : 'Crear cuenta' }}
          </button>
        </form>
        <p class="mt-6">
          ¿Ya tienes cuenta? <a routerLink="/iniciar-sesion" class="link">Iniciar sesión</a>
        </p>
      </sp-account-layout>
    }
  `,
})
export class RegisterPage {
  protected readonly passwordHint = NEW_PASSWORD_HINT;
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [requiredText, Validators.maxLength(120)]],
    email: ['', [requiredText, Validators.email, Validators.maxLength(254)]],
    password: ['', NEW_PASSWORD_VALIDATORS],
  });
  protected readonly submission = new Submission();
  protected readonly sentTo = signal<string | null>(null);
  private readonly account = inject(Account);

  protected async submit(event: Event): Promise<void> {
    const value = this.form.getRawValue();
    if (await this.submission.submit(event, this.form, () => this.account.register(value))) {
      this.sentTo.set(value.email.trim());
      this.form.reset();
    }
  }
}
