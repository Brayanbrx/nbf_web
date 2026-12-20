import { Component, computed, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Submission } from 'shared';
import { BundleApi } from '../../core/bundle-api';
import { EditsData } from '../../core/pending-changes';
import { PRODUCT_STATUS } from '../../core/product-api';
import { LoadState } from '../../layout/load-state';
import { ProblemAlert } from '../../layout/problem-alert';
import { DONE, PublicationAction, PublicationActions } from '../../layout/publication-actions';
import { BundleForm } from './bundle-form';
import { BundlePrice } from './bundle-price';
import { BundleStore } from './bundle-store';

@Component({
  selector: 'spa-bundle-page',
  imports: [BundleForm, BundlePrice, LoadState, ProblemAlert, PublicationActions, RouterLink],
  providers: [BundleStore],
  template: `
    <a routerLink="/combos" class="btn-link">← Combos</a>
    <spa-load-state [resource]="store.resource" />
    @if (store.bundle(); as bundle) {
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <h1 class="text-2xl font-semibold break-words">{{ bundle.name }}</h1>
          <p class="text-ink-muted">
            <span data-testid="bundle-status">{{ status[bundle.status] }}</span> · {{ bundle.sku }}
          </p>
        </div>
        <spa-publication-actions
          noun="combo"
          module="bundles"
          [status]="bundle.status"
          [unsaved]="unsaved"
          [run]="change"
          (asked)="clear()"
        />
      </div>
      @if (bundle.status === 'PUBLISHED') {
        @if (!bundle.visible) {
          <p class="alert alert-info mt-4">
            Ahora no se ve en la tienda, porque tampoco se ve {{ hidden() }}. Publícalo o quítalo
            del combo.
          </p>
        } @else if (bundle.availability === 'OUT_OF_STOCK') {
          <p class="alert alert-info mt-4">
            Se ve en la tienda, pero no se puede pedir: está agotado {{ soldOut() }}.
          </p>
        }
      }
      <p role="status" [class]="store.notice() ? 'alert alert-success mt-4' : ''">
        {{ store.notice() }}
      </p>
      <spa-problem-alert
        class="mt-4 block empty:hidden"
        [problem]="acting.problem()"
        (reload)="reload()"
      />
      <div class="mt-6 max-w-3xl space-y-6">
        <spa-bundle-price />
        <spa-bundle-form />
      </div>
    }
  `,
})
export class BundlePage implements EditsData {
  protected readonly store = inject(BundleStore);
  protected readonly status = PRODUCT_STATUS;
  protected readonly acting = new Submission();
  private readonly api = inject(BundleApi);
  private readonly form = viewChild(BundleForm);
  protected readonly hidden = computed(() => this.names((item) => !item.visible));
  protected readonly soldOut = computed(() =>
    this.names((item) => item.availability === 'OUT_OF_STOCK'),
  );

  hasChanges(): boolean {
    return this.form()?.hasChanges() ?? false;
  }

  protected readonly unsaved = () => this.hasChanges();
  protected readonly change = (action: PublicationAction) =>
    this.acting.run(async () =>
      this.store.saved(
        await this.api.changeStatus(this.store.bundle()!, action),
        `Combo ${DONE[action]}.`,
      ),
    );

  protected clear(): void {
    this.acting.clear();
    this.store.notice.set('');
  }

  protected reload(): void {
    this.clear();
    this.store.reload();
  }

  private names(matches: (item: { visible: boolean; availability: string }) => boolean): string {
    const names = (this.store.bundle()?.items ?? []).filter(matches).map(({ name }) => `«${name}»`);
    return new Intl.ListFormat('es').format(names);
  }
}
