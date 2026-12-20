import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Submission } from 'shared';
import { Account } from '../account';
import { AccountLayout } from '../account-layout';
import { takeLinkToken } from '../link-token';

/** Confirma con un botón y no al abrir: los antivirus de correo visitan los enlaces y gastarían el token. */
@Component({
  selector: 'sp-verify-email-page',
  imports: [AccountLayout, RouterLink],
  template: `
    @if (verified()) {
      <sp-account-layout heading="Correo confirmado">
        <p role="status">Tu cuenta está activa.</p>
        <a routerLink="/iniciar-sesion" class="btn btn-primary mt-6 w-full">Iniciar sesión</a>
      </sp-account-layout>
    } @else if (token && submission.problem()?.code !== 'TOKEN_INVALID') {
      <sp-account-layout heading="Confirma tu correo">
        <p>Falta un paso para activar tu cuenta.</p>
        @if (submission.problem(); as problem) {
          <p class="alert alert-error mt-4" role="alert">{{ problem.detail }}</p>
        }
        <button
          type="button"
          class="btn btn-primary mt-6 w-full"
          [disabled]="submission.pending()"
          (click)="verify(token)"
        >
          {{ submission.pending() ? 'Confirmando…' : 'Confirmar mi correo' }}
        </button>
      </sp-account-layout>
    } @else {
      <sp-account-layout heading="Este enlace no sirve">
        <p role="alert">El enlace no es válido, ya se usó o venció.</p>
        <p class="mt-3 text-ink-muted">
          Si ya confirmaste tu correo, inicia sesión. Si no, al iniciar sesión podrás pedir otro
          enlace.
        </p>
        <a routerLink="/iniciar-sesion" class="btn btn-primary mt-6 w-full">Iniciar sesión</a>
      </sp-account-layout>
    }
  `,
})
export class VerifyEmailPage {
  protected readonly token = takeLinkToken();
  protected readonly submission = new Submission();
  protected readonly verified = signal(false);
  private readonly account = inject(Account);

  protected async verify(token: string): Promise<void> {
    this.verified.set(await this.submission.run(() => this.account.verifyEmail(token)));
  }
}
