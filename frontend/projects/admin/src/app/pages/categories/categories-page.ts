import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Submission } from 'shared';
import { ADMIN } from '../../core/api';
import { CatalogApi, Category } from '../../core/catalog-api';
import { moved } from '../../core/catalog-forms';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { OrderButtons } from '../../layout/order-buttons';
import { ProblemAlert } from '../../layout/problem-alert';
import { CategoryDialog } from './category-dialog';
import { CategoryRow, toRows } from './category-tree';

@Component({
  selector: 'spa-categories-page',
  imports: [CategoryDialog, LoadState, OrderButtons, ProblemAlert],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold">Categorías</h1>
      @if (canManage) {
        <button type="button" class="btn btn-primary" (click)="open(null)">Nueva categoría</button>
      }
    </div>
    <p class="mt-1 text-ink-muted">
      Son comunes a todas las marcas. Admiten tres niveles y se muestran en este orden.
    </p>
    <p role="status" [class]="notice() ? 'alert alert-success mt-4 max-w-3xl' : ''">
      {{ notice() }}
    </p>
    <spa-problem-alert
      class="mt-4 block max-w-3xl empty:hidden"
      [problem]="ordering.problem()"
      (reload)="reload('')"
    />
    <div class="mt-6 max-w-3xl">
      <spa-load-state [resource]="categories" />
      @if (rows().length) {
        <ul class="divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10">
          @for (row of rows(); track row.category.id) {
            <li
              class="flex items-center gap-3 py-2 pr-4 sm:gap-4"
              [style.padding-left.rem]="1 + row.depth * 1.5"
            >
              <div class="min-w-0 grow break-words">
                <p>
                  @if (row.depth) {
                    <span class="text-ink-muted" aria-hidden="true">└ </span>
                    <span class="sr-only">Nivel {{ row.depth + 1 }}:</span>
                  }
                  {{ row.category.name }}
                </p>
                <p class="text-sm text-ink-muted">
                  {{ row.category.slug }}{{ row.category.active ? '' : ' · Desactivada' }}
                </p>
              </div>
              @if (canManage) {
                <button
                  type="button"
                  class="btn-link"
                  [attr.aria-label]="'Editar ' + row.category.name"
                  (click)="open(row.category)"
                >
                  Editar
                </button>
                <spa-order-buttons
                  [name]="row.category.name"
                  [index]="row.index"
                  [count]="row.siblings.length"
                  (moved)="move(row, $event)"
                />
              }
            </li>
          }
        </ul>
      } @else if (categories.hasValue()) {
        <p class="card" role="status">Todavía no hay categorías.</p>
      }
    </div>
    @if (editing(); as target) {
      <spa-category-dialog
        [category]="target.category"
        [categories]="list()"
        (closed)="editing.set(null)"
        (saved)="reload($event)"
      />
    }
  `,
})
export class CategoriesPage {
  protected readonly canManage = inject(Session).has('categories.manage');
  protected readonly categories = httpResource<Category[]>(() => `${ADMIN}/categories`);
  protected readonly list = computed(() =>
    this.categories.hasValue() ? (this.categories.value() ?? []) : [],
  );
  protected readonly rows = computed(() => toRows(this.list()));
  protected readonly ordering = new Submission();
  protected readonly notice = signal('');
  protected readonly editing = signal<{ category: Category | null } | null>(null);
  private readonly api = inject(CatalogApi);

  protected open(category: Category | null): void {
    this.notice.set('');
    this.editing.set({ category });
  }

  protected async move(row: CategoryRow, step: -1 | 1): Promise<void> {
    this.notice.set('');
    const siblings = moved(row.siblings, row.index, step);
    await this.ordering.run(async () => {
      await this.api.orderCategories(
        row.category.parentId,
        siblings.map((category) => category.id),
      );
      // Solo cambia el orden entre hermanas: basta con ponerlas al final en su orden nuevo.
      const ids = new Set(siblings.map((category) => category.id));
      this.categories.set([...this.list().filter(({ id }) => !ids.has(id)), ...siblings]);
    });
  }

  protected reload(notice: string): void {
    this.editing.set(null);
    this.ordering.clear();
    this.notice.set(notice);
    this.categories.reload();
  }
}
