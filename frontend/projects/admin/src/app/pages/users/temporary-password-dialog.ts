import { Component, input, output, signal } from '@angular/core';
import { Modal } from 'shared';
import { UserWithPassword } from '../../core/api';

/** Única ocasión en que se ve la contraseña temporal: no se guarda ni se puede volver a consultar. */
@Component({
  selector: 'spa-temporary-password-dialog',
  imports: [Modal],
  template: `
    <sps-modal heading="Contraseña temporal" [persistent]="true">
      <p>
        Entrégala a <strong>{{ result().user.fullName }}</strong> (usuario
        <strong>{{ result().user.username }}</strong>) por un medio seguro. Vale 24 horas y deberá
        cambiarla al entrar.
      </p>
      <p
        class="rounded-brand bg-surface-alt px-4 py-3 text-center font-mono text-lg break-all select-all"
        data-testid="temporary-password"
      >
        {{ result().temporaryPassword }}
      </p>
      <p class="text-sm text-ink-muted">No podrás verla de nuevo después de cerrar esta ventana.</p>
      <div class="flex flex-wrap justify-end gap-2">
        <button type="button" class="btn btn-secondary" (click)="copy()">Copiar</button>
        <button type="button" class="btn btn-primary" (click)="closed.emit()">Ya la guardé</button>
      </div>
      <p role="status" class="text-right text-sm text-ink-muted">{{ copyStatus() }}</p>
    </sps-modal>
  `,
})
export class TemporaryPasswordDialog {
  readonly result = input.required<UserWithPassword>();
  readonly closed = output<void>();

  protected readonly copyStatus = signal('');

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.result().temporaryPassword);
      this.copyStatus.set('Copiada.');
    } catch {
      this.copyStatus.set('No se pudo copiar. Selecciónala y cópiala a mano.');
    }
  }
}
