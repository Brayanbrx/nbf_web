import { Component, signal } from '@angular/core';
import { PasswordForm } from './password-form';

@Component({
  selector: 'spa-own-password-page',
  imports: [PasswordForm],
  template: `
    <h1 class="text-2xl font-semibold">Cambiar mi contraseña</h1>
    <p class="mt-1 text-ink-muted">Se cerrarán las sesiones abiertas en otros equipos.</p>
    @if (done()) {
      <p class="alert alert-success mt-4 max-w-md" role="status">Contraseña cambiada.</p>
    }
    <div class="card mt-6 max-w-md"><spa-password-form (changed)="done.set(true)" /></div>
  `,
})
export class OwnPasswordPage {
  protected readonly done = signal(false);
}
