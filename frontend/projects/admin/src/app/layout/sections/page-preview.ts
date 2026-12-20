import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, TemplateRef, contentChild, signal, viewChild } from '@angular/core';

/** Marco de una vista previa: ancho de celular y pantalla completa. Su plantilla recibe si es celular. */
@Component({
  selector: 'spa-page-preview',
  imports: [NgTemplateOutlet],
  host: { class: 'block min-w-0' },
  template: `
    <div class="flex flex-wrap items-center justify-between gap-2 pb-3">
      <h2 class="font-semibold">Vista previa</h2>
      <div class="flex flex-wrap items-center gap-2">
        <ng-container [ngTemplateOutlet]="modes" />
        <button type="button" class="btn btn-secondary px-3 text-sm" (click)="expand()">
          Ampliar
        </button>
      </div>
    </div>
    <!-- relative: sin él, los textos ocultos de la tienda se saldrían del recuadro y alargarían el panel. -->
    <div
      class="relative max-h-[calc(100dvh-10rem)] overflow-y-auto rounded-brand border border-ink/15 bg-ink/5"
    >
      <ng-container
        [ngTemplateOutlet]="page()"
        [ngTemplateOutletContext]="{ $implicit: mobile() }"
      />
    </div>
    <dialog
      #viewer
      (close)="expanded.set(false)"
      aria-label="Vista previa ampliada"
      class="m-auto h-dvh max-h-dvh w-screen max-w-full bg-surface-alt text-ink backdrop:bg-ink/50"
    >
      <div
        class="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 bg-surface p-3"
      >
        <ng-container [ngTemplateOutlet]="modes" />
        <button type="button" class="btn btn-primary px-3 text-sm" (click)="viewer.close()">
          Cerrar
        </button>
      </div>
      @if (expanded()) {
        <ng-container
          [ngTemplateOutlet]="page()"
          [ngTemplateOutletContext]="{ $implicit: mobile() }"
        />
      }
    </dialog>
    <ng-template #modes>
      <div
        class="flex rounded-brand bg-ink/5 p-1"
        role="group"
        aria-label="Ancho de la vista previa"
      >
        <button
          type="button"
          class="mode"
          [attr.aria-pressed]="!mobile()"
          (click)="mobile.set(false)"
        >
          Ajustar
        </button>
        <button
          type="button"
          class="mode"
          [attr.aria-pressed]="mobile()"
          (click)="mobile.set(true)"
        >
          Celular
        </button>
      </div>
    </ng-template>
  `,
  styles: `
    .mode {
      cursor: pointer;
      min-height: 2.75rem;
      padding: 0 0.75rem;
      font-weight: 500;
      font-size: 0.875rem;
      border-radius: calc(var(--sp-radius) - 3px);
    }
    .mode[aria-pressed='true'] {
      background: var(--sp-color-surface);
      color: var(--sp-color-primary);
      box-shadow: 0 1px 4px #0002;
    }
  `,
})
export class PagePreview {
  protected readonly page = contentChild.required(TemplateRef);
  protected readonly mobile = signal(false);
  protected readonly expanded = signal(false);
  private readonly viewer = viewChild.required<ElementRef<HTMLDialogElement>>('viewer');

  expand(): void {
    this.expanded.set(true);
    this.viewer().nativeElement.showModal();
  }
}
