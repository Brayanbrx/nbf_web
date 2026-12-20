import { Component, Resource, computed, input } from '@angular/core';
import { toProblem } from 'shared';

/** Estado de carga y error de una lectura; el contenido lo pinta cada página cuando hay datos. */
@Component({
  selector: 'spa-load-state',
  template: `
    @if (problem(); as error) {
      <div class="alert alert-error" role="alert">
        <p>{{ error.detail }}</p>
        <button type="button" class="btn-link" (click)="resource().reload()">Reintentar</button>
      </div>
    } @else if (!resource().hasValue() && resource().isLoading()) {
      <p role="status" class="py-6 text-ink-muted">Cargando…</p>
    }
  `,
})
export class LoadState {
  readonly resource = input.required<Resource<unknown> & { reload(): boolean }>();

  protected readonly problem = computed(() => {
    const error = this.resource().error();
    return error ? toProblem(error) : null;
  });
}
