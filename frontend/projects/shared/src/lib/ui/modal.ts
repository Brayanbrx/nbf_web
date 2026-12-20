import { Component, ElementRef, afterNextRender, input, output, viewChild } from '@angular/core';

let nextId = 0;

/**
 * Diálogo modal sobre el elemento nativo: el navegador retiene el foco y lo devuelve al cerrar.
 * Se muestra mientras exista en la plantilla (`@if`); al cancelar emite {@link dismissed}.
 */
@Component({
  selector: 'sps-modal',
  template: `
    <dialog
      #dialog
      class="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-brand bg-surface p-6 text-ink shadow-xl backdrop:bg-ink/50"
      [attr.aria-labelledby]="id"
      (cancel)="cancel($event)"
    >
      <h2 [id]="id" class="text-lg font-semibold text-ink">{{ heading() }}</h2>
      <div class="mt-3 space-y-4"><ng-content /></div>
    </dialog>
  `,
})
export class Modal {
  readonly heading = input.required<string>();
  /** Con valor `true`, Escape no cierra (p. ej. una contraseña que solo se muestra una vez). */
  readonly persistent = input(false);
  readonly dismissed = output<void>();

  protected readonly id = `sps-modal-${nextId++}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  protected cancel(event: Event): void {
    event.preventDefault();
    if (!this.persistent()) {
      this.dismissed.emit();
    }
  }
}
