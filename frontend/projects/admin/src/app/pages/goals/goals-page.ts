import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Submission } from 'shared';
import { ADMIN } from '../../core/api';
import { CatalogApi, WellnessGoal } from '../../core/catalog-api';
import { moved } from '../../core/catalog-forms';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { OrderButtons } from '../../layout/order-buttons';
import { ProblemAlert } from '../../layout/problem-alert';
import { GOAL_ICONS, GoalDialog } from './goal-dialog';

@Component({
  selector: 'spa-goals-page',
  imports: [GoalDialog, LoadState, OrderButtons, ProblemAlert],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold">Objetivos de bienestar</h1>
      @if (canManage) {
        <button type="button" class="btn btn-primary" (click)="open(null)">Nuevo objetivo</button>
      }
    </div>
    <p class="mt-1 text-ink-muted">
      Otra forma de encontrar productos, como «Energía» o «Descanso».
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
      <spa-load-state [resource]="goals" />
      @if (list().length) {
        <ul class="divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10">
          @for (goal of list(); track goal.id; let index = $index) {
            <li class="flex items-center gap-3 px-4 py-2 sm:gap-4">
              <div class="min-w-0 grow break-words">
                <p>{{ goal.name }}</p>
                <p class="text-sm text-ink-muted">
                  Ícono: {{ iconLabel(goal.icon) }}{{ goal.active ? '' : ' · Desactivado' }}
                </p>
              </div>
              @if (canManage) {
                <button
                  type="button"
                  class="btn-link"
                  [attr.aria-label]="'Editar ' + goal.name"
                  (click)="open(goal)"
                >
                  Editar
                </button>
                <spa-order-buttons
                  [name]="goal.name"
                  [index]="index"
                  [count]="list().length"
                  (moved)="move(index, $event)"
                />
              }
            </li>
          }
        </ul>
      } @else if (goals.hasValue()) {
        <p class="card" role="status">Todavía no hay objetivos.</p>
      }
    </div>
    @if (editing(); as target) {
      <spa-goal-dialog [goal]="target.goal" (closed)="editing.set(null)" (saved)="reload($event)" />
    }
  `,
})
export class GoalsPage {
  protected readonly canManage = inject(Session).has('wellness.manage');
  protected readonly goals = httpResource<WellnessGoal[]>(() => `${ADMIN}/wellness-goals`);
  protected readonly list = computed(() =>
    this.goals.hasValue() ? (this.goals.value() ?? []) : [],
  );
  protected readonly ordering = new Submission();
  protected readonly notice = signal('');
  protected readonly editing = signal<{ goal: WellnessGoal | null } | null>(null);
  private readonly api = inject(CatalogApi);

  protected iconLabel(icon: string): string {
    return GOAL_ICONS.find((option) => option.value === icon)?.label ?? icon;
  }

  protected open(goal: WellnessGoal | null): void {
    this.notice.set('');
    this.editing.set({ goal });
  }

  protected async move(index: number, step: -1 | 1): Promise<void> {
    this.notice.set('');
    const next = moved(this.list(), index, step);
    await this.ordering.run(async () => {
      await this.api.orderGoals(next.map((goal) => goal.id));
      this.goals.set(next);
    });
  }

  protected reload(notice: string): void {
    this.editing.set(null);
    this.ordering.clear();
    this.notice.set(notice);
    this.goals.reload();
  }
}
