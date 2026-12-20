import { Component, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Submission } from 'shared';
import { EditsData } from '../../core/pending-changes';
import { PRODUCT_STATUS, ProductApi } from '../../core/product-api';
import { LoadState } from '../../layout/load-state';
import { ProblemAlert } from '../../layout/problem-alert';
import { DONE, PublicationAction, PublicationActions } from '../../layout/publication-actions';
import { ProductForm } from './product-form';
import { ProductPrice } from './product-price';
import { ProductStore } from './product-store';

@Component({
  selector: 'spa-product-page',
  imports: [RouterLink, LoadState, ProblemAlert, ProductForm, ProductPrice, PublicationActions],
  providers: [ProductStore],
  template: `
    <a routerLink="/productos" class="btn-link">← Productos</a>
    <spa-load-state [resource]="store.resource" />
    @if (store.product(); as product) {
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <h1 class="text-2xl font-semibold break-words">{{ product.name }}</h1>
          <p class="text-ink-muted">
            <span data-testid="product-status">{{ status[product.status] }}</span> ·
            {{ product.brand.name }} · {{ product.sku }}
          </p>
        </div>
        <spa-publication-actions
          noun="producto"
          module="products"
          unpublishHint="Si solo se terminó, es mejor marcarlo como agotado."
          [status]="product.status"
          [unsaved]="unsaved"
          [run]="change"
          (asked)="clear()"
        />
      </div>
      @if (product.status === 'PUBLISHED' && product.brand.status !== 'PUBLISHED') {
        <p class="alert alert-info mt-4">
          Todavía no se ve en la tienda: falta publicar la marca {{ product.brand.name }}.
        </p>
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
        <spa-product-price />
        <spa-product-form />
      </div>
    }
  `,
})
export class ProductPage implements EditsData {
  protected readonly store = inject(ProductStore);
  protected readonly status = PRODUCT_STATUS;
  protected readonly acting = new Submission();
  private readonly api = inject(ProductApi);
  private readonly form = viewChild(ProductForm);

  hasChanges(): boolean {
    return this.form()?.hasChanges() ?? false;
  }

  protected readonly unsaved = () => this.hasChanges();
  protected readonly change = (action: PublicationAction) =>
    this.acting.run(async () =>
      this.store.saved(
        await this.api.changeStatus(this.store.product()!, action),
        `Producto ${DONE[action]}.`,
      ),
    );

  protected clear(): void {
    this.acting.clear();
    this.store.notice.set('');
  }

  protected reload(): void {
    this.acting.clear();
    this.store.reload();
  }
}
