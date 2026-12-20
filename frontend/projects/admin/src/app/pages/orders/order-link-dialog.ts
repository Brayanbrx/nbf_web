import { Component, DOCUMENT, computed, inject, input, output, signal } from '@angular/core';
import { Modal, Submission } from 'shared';
import { Order, OrderApi, customerChat } from '../../core/order-api';
import { ProblemAlert } from '../../layout/problem-alert';

/** Enlace privado nuevo. Es la única vez que se ve: en el servidor solo queda su huella. */
@Component({
  selector: 'spa-order-link-dialog',
  imports: [Modal, ProblemAlert],
  template: `
    <sps-modal
      [heading]="link() ? 'Enlace nuevo' : '¿Crear otro enlace privado?'"
      [persistent]="!!link()"
      (dismissed)="closed.emit()"
    >
      @if (link(); as link) {
        <p>Envíaselo solo al cliente: quien lo tenga puede ver el pedido y aceptar el total.</p>
        <p
          class="rounded-brand bg-surface-alt px-4 py-3 text-sm break-all select-all"
          data-testid="private-link"
        >
          {{ link }}
        </p>
        <p class="text-sm text-ink-muted">No podrás verlo de nuevo después de cerrar.</p>
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="btn btn-secondary" (click)="copy(link)">Copiar</button>
          @if (chat(); as chat) {
            <a [href]="chat" target="_blank" rel="noopener" class="btn btn-secondary"
              >Enviar por WhatsApp</a
            >
          }
          <button type="button" class="btn btn-primary" (click)="closed.emit()">Listo</button>
        </div>
        <p role="status" class="text-right text-sm text-ink-muted">{{ copied() }}</p>
      } @else {
        <p>El enlace que tiene ahora dejará de funcionar.</p>
        <spa-problem-alert
          class="block empty:hidden"
          [problem]="creating.problem()"
          (reload)="reload.emit()"
        />
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="btn btn-secondary" (click)="closed.emit()">Volver</button>
          <button
            type="button"
            class="btn btn-primary"
            [disabled]="creating.pending()"
            (click)="create()"
          >
            Crear enlace
          </button>
        </div>
      }
    </sps-modal>
  `,
})
export class OrderLinkDialog {
  readonly data = input.required<Order>();
  readonly created = output<Order>();
  readonly closed = output<void>();
  readonly reload = output<void>();
  private readonly api = inject(OrderApi);
  private readonly origin = inject(DOCUMENT).location.origin;
  protected readonly creating = new Submission();
  protected readonly link = signal('');
  protected readonly copied = signal('');
  protected readonly chat = computed(() => {
    const { reference, contactPhone, delivery } = this.data().order;
    return customerChat(
      contactPhone ?? delivery?.phone ?? null,
      `Hola. Este es el enlace privado de tu pedido ${reference}; no lo compartas: ${this.link()}`,
    );
  });

  protected async create(): Promise<void> {
    await this.creating.run(async () => {
      const { token, order } = await this.api.newLink(this.data());
      this.link.set(`${this.origin}/pedido#${token}`);
      this.created.emit(order);
    });
  }

  protected async copy(link: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(link);
      this.copied.set('Copiado.');
    } catch {
      this.copied.set('No se pudo copiar. Selecciónalo y cópialo a mano.');
    }
  }
}
