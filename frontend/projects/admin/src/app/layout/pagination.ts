import { Component, computed, input, output } from '@angular/core';
import { Page } from '../core/api';

@Component({
  selector: 'spa-pagination',
  template: `
    <nav
      class="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"
      aria-label="Paginación"
    >
      <p class="text-ink-muted" role="status">{{ from() }}–{{ to() }} de {{ data().total }}</p>
      <div class="flex gap-2">
        <button
          type="button"
          class="btn btn-secondary"
          [disabled]="data().page === 0"
          (click)="moved.emit(data().page - 1)"
        >
          Anterior
        </button>
        <button
          type="button"
          class="btn btn-secondary"
          [disabled]="to() >= data().total"
          (click)="moved.emit(data().page + 1)"
        >
          Siguiente
        </button>
      </div>
    </nav>
  `,
})
export class Pagination {
  readonly data = input.required<Page<unknown>>();
  readonly moved = output<number>();

  protected readonly from = computed(() =>
    this.data().items.length ? this.data().page * this.data().size + 1 : 0,
  );
  protected readonly to = computed(
    () => this.data().page * this.data().size + this.data().items.length,
  );
}
