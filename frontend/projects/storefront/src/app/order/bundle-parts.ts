import { Component, computed, input } from '@angular/core';
import { BundlePart } from './order-api';

/** Lo que lleva un combo, en una línea de un pedido. */
@Component({
  selector: 'sp-bundle-parts',
  host: { class: 'block text-sm text-ink-muted empty:hidden' },
  template: `
    @if (parts().length) {
      <p>{{ heading() }}</p>
      <ul class="list-disc pl-5">
        @for (part of parts(); track $index) {
          <li class="break-words">{{ part.quantity }} × {{ part.name }} ({{ part.brandName }})</li>
        }
      </ul>
    }
  `,
})
export class BundleParts {
  readonly parts = input.required<BundlePart[]>();
  /** Cuántos combos se piden: las cantidades de la lista son de cada uno. */
  readonly bundles = input(1);
  protected readonly heading = computed(() =>
    this.bundles() > 1 ? 'Cada combo lleva:' : 'El combo lleva:',
  );
}
