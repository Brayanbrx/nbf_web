import { Component, inject, input, signal } from '@angular/core';
import { Submission } from 'shared';
import { Account } from './account';

/** Pide otro enlace de confirmación. La respuesta no revela si la cuenta existe. */
@Component({
  selector: 'sp-resend-verification',
  template: `
    <button
      type="button"
      class="btn btn-secondary"
      [disabled]="submission.pending()"
      (click)="resend()"
    >
      {{ submission.pending() ? 'Enviando…' : 'Enviar otro enlace' }}
    </button>
    <p role="status" class="mt-2 text-sm text-ink-muted">
      {{ sent() ? 'Listo. Usa solo el último enlace que recibas.' : '' }}
    </p>
    @if (submission.problem(); as problem) {
      <p class="alert alert-error mt-2" role="alert">{{ problem.detail }}</p>
    }
  `,
})
export class ResendVerification {
  readonly email = input.required<string>();

  protected readonly submission = new Submission();
  protected readonly sent = signal(false);
  private readonly account = inject(Account);

  protected async resend(): Promise<void> {
    this.sent.set(false);
    this.sent.set(await this.submission.run(() => this.account.resendVerification(this.email())));
  }
}
