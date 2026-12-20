import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Submission } from 'shared';
import { EditsData } from '../../core/pending-changes';
import { PRODUCT_STATUS, ProductApi } from '../../core/product-api';
import { LoadState } from '../../layout/load-state';
import { ProblemAlert } from '../../layout/problem-alert';
import { DONE, PublicationAction, PublicationActions } from '../../layout/publication-actions';
import { ProductStore } from './product-store';

@Component({
  selector: 'spa-product-page',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    LoadState,
    ProblemAlert,
    PublicationActions,
  ],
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
          @if (product.status === 'PUBLISHED' && product.brand.status === 'PUBLISHED') {
            <a class="btn-link" target="_blank" rel="noopener" [href]="'/productos/' + product.slug"
              >Ver en la tienda</a
            >
          }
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
      <nav class="mt-4 border-b border-ink/15" aria-label="Ficha del producto">
        <ul class="flex flex-wrap gap-x-1">
          @for (tab of tabs; track tab.path) {
            <li>
              <a
                [routerLink]="tab.path"
                routerLinkActive="border-primary! text-primary"
                ariaCurrentWhenActive="page"
                class="flex min-h-11 items-center border-b-2 border-transparent px-3 font-medium"
                (click)="store.notice.set('')"
                >{{ tab.label }}</a
              >
            </li>
          }
        </ul>
      </nav>
      <p role="status" [class]="store.notice() ? 'alert alert-success mt-4' : ''">
        {{ store.notice() }}
      </p>
      <spa-problem-alert
        class="mt-4 block empty:hidden"
        [problem]="acting.problem()"
        (reload)="reload()"
      />
      <div class="mt-6"><router-outlet (activate)="tab = $event" (deactivate)="tab = null" /></div>
    }
  `,
})
export class ProductPage {
  protected readonly store = inject(ProductStore);
  protected readonly status = PRODUCT_STATUS;
  protected readonly acting = new Submission();
  private readonly api = inject(ProductApi);
  protected readonly tabs = [
    { path: './datos', label: 'Datos' },
    { path: './pagina', label: 'Página' },
  ];
  /** La pestaña abierta: avisa al salir si tiene cambios. */
  protected tab: EditsData | null = null;
  protected readonly unsaved = () => this.tab?.hasChanges() ?? false;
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
