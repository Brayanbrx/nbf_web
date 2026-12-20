import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Modal } from 'shared';
import { ProductStatus } from '../core/product-api';
import { Session } from '../core/session';

export type PublicationAction = 'publish' | 'unpublish' | 'archive' | 'restore';

interface Texts {
  label: string;
  title: string;
  text: string;
  danger?: boolean;
}

/** Aviso al terminar: «Producto publicado.» */
export const DONE: Record<PublicationAction, string> = {
  publish: 'publicado',
  unpublish: 'retirado de la tienda',
  archive: 'archivado',
  restore: 'recuperado como borrador',
};

/** Publicar, retirar, archivar y recuperar un producto o un combo, cada paso con su confirmación. */
@Component({
  selector: 'spa-publication-actions',
  imports: [Modal],
  host: { class: 'flex flex-wrap gap-2' },
  template: `
    @for (action of available(); track action) {
      <button
        type="button"
        class="btn"
        [class]="action === 'publish' || action === 'restore' ? 'btn-primary' : 'btn-secondary'"
        (click)="ask(action)"
      >
        {{ texts()[action].label }}
      </button>
    }
    @if (asking(); as action) {
      <sps-modal [heading]="texts()[action].title" (dismissed)="asking.set(null)">
        <p>{{ texts()[action].text }}</p>
        @if (action === 'publish' && unsaved()()) {
          <p class="alert border-warning/50 bg-warning/5">
            Hay cambios sin guardar en la ficha: no se publicarán.
          </p>
        }
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="btn btn-secondary" (click)="asking.set(null)">
            Cancelar
          </button>
          <button
            type="button"
            class="btn"
            [class]="texts()[action].danger ? 'btn-danger' : 'btn-primary'"
            [disabled]="running()"
            (click)="confirm(action)"
          >
            {{ texts()[action].label }}
          </button>
        </div>
      </sps-modal>
    }
  `,
})
export class PublicationActions {
  readonly status = input.required<ProductStatus>();
  /** En masculino singular: «producto», «combo». */
  readonly noun = input.required<string>();
  /** Prefijo de sus permisos. */
  readonly module = input.required<'products' | 'bundles'>();
  /** Qué más conviene saber antes de retirarlo. */
  readonly unpublishHint = input('');
  readonly unsaved = input.required<() => boolean>();
  readonly run = input.required<(action: PublicationAction) => Promise<unknown>>();
  readonly asked = output<void>();

  protected readonly asking = signal<PublicationAction | null>(null);
  protected readonly running = signal(false);
  private readonly session = inject(Session);
  protected readonly texts = computed((): Record<PublicationAction, Texts> => {
    const noun = this.noun();
    return {
      publish: {
        label: 'Publicar',
        title: `¿Publicar este ${noun}?`,
        text: 'Se verá en la tienda con los datos guardados.',
      },
      unpublish: {
        label: 'Retirar de la tienda',
        title: `¿Retirar este ${noun} de la tienda?`,
        text: `Dejará de verse y volverá a ser un borrador. ${this.unpublishHint()}`.trim(),
        danger: true,
      },
      archive: {
        label: 'Archivar',
        title: `¿Archivar este ${noun}?`,
        text: 'Dejará de verse en la tienda. Se conservan sus datos y puedes recuperarlo cuando quieras.',
        danger: true,
      },
      restore: {
        label: 'Recuperar',
        title: `¿Recuperar este ${noun}?`,
        text: 'Volverá a ser un borrador.',
      },
    };
  });
  protected readonly available = computed((): PublicationAction[] => {
    const archive = this.session.has(`${this.module()}.archive`);
    const publish = this.session.has(`${this.module()}.publish`);
    switch (this.status()) {
      case 'DRAFT':
        return [
          ...(archive ? (['archive'] as const) : []),
          ...(publish ? (['publish'] as const) : []),
        ];
      case 'PUBLISHED':
        return [
          ...(archive ? (['archive'] as const) : []),
          ...(publish ? (['unpublish'] as const) : []),
        ];
      case 'ARCHIVED':
        return archive ? ['restore'] : [];
    }
  });

  protected ask(action: PublicationAction): void {
    this.asked.emit();
    this.asking.set(action);
  }

  protected async confirm(action: PublicationAction): Promise<void> {
    this.running.set(true);
    await this.run()(action);
    this.running.set(false);
    this.asking.set(null);
  }
}
