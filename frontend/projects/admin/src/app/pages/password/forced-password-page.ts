import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Session } from '../../core/session';
import { AccessLayout } from '../../layout/access-layout';
import { PasswordForm } from './password-form';

@Component({
  selector: 'spa-forced-password-page',
  imports: [AccessLayout, PasswordForm],
  template: `
    <spa-access-layout heading="Elige tu contraseña">
      <p class="mb-4 text-ink-muted">
        Entraste con una contraseña temporal. Cámbiala para usar el panel.
      </p>
      <spa-password-form currentLabel="Contraseña temporal" (changed)="router.navigateByUrl('/')" />
      <button type="button" class="btn-link mt-2" (click)="leave()">Salir</button>
    </spa-access-layout>
  `,
})
export class ForcedPasswordPage {
  protected readonly router = inject(Router);
  private readonly session = inject(Session);

  protected async leave(): Promise<void> {
    await this.session.logout();
    await this.router.navigateByUrl('/iniciar-sesion');
  }
}
