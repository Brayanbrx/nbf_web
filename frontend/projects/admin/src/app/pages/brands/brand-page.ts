import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Modal, Submission } from 'shared';
import { BRAND_STATUS, Brand, CatalogApi } from '../../core/catalog-api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { ProblemAlert } from '../../layout/problem-alert';
import { BrandStore } from './brand-store';

type Action = 'publish' | 'unpublish' | 'archive' | 'restore';

const ACTIONS: Record<
  Action,
  { title: string; text: string; button: string; done: string; danger?: boolean }
> = {
  publish: {
    title: '¿Publicar esta marca?',
    text: 'Se verá en la tienda con los datos guardados.',
    button: 'Publicar',
    done: 'Marca publicada.',
  },
  unpublish: {
    title: '¿Retirar esta marca de la tienda?',
    text: 'Su página y sus productos dejarán de verse. Vuelve a borrador y puedes publicarla de nuevo.',
    button: 'Retirar',
    done: 'Marca retirada de la tienda.',
    danger: true,
  },
  archive: {
    title: '¿Archivar esta marca?',
    text: 'Se conservan todos sus datos y puedes recuperarla cuando quieras.',
    button: 'Archivar',
    done: 'Marca archivada.',
    danger: true,
  },
  restore: {
    title: '¿Recuperar esta marca?',
    text: 'Volverá a ser un borrador.',
    button: 'Recuperar',
    done: 'Marca recuperada como borrador.',
  },
};

@Component({
  selector: 'spa-brand-page',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, LoadState, Modal, ProblemAlert],
  providers: [BrandStore],
  template: `
    <a routerLink="/marcas" class="btn-link">← Marcas</a>
    <spa-load-state [resource]="store.resource" />
    @if (store.brand(); as brand) {
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-semibold">{{ brand.name }}</h1>
          <p class="text-ink-muted" data-testid="brand-status">{{ status[brand.status] }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          @switch (brand.status) {
            @case ('DRAFT') {
              @if (session.has('brands.archive')) {
                <button type="button" class="btn btn-secondary" (click)="ask('archive')">
                  Archivar
                </button>
              }
              @if (session.has('brands.publish')) {
                <button type="button" class="btn btn-primary" (click)="ask('publish')">
                  Publicar
                </button>
              }
            }
            @case ('PUBLISHED') {
              @if (session.has('brands.publish')) {
                <button type="button" class="btn btn-secondary" (click)="ask('unpublish')">
                  Retirar de la tienda
                </button>
              }
            }
            @case ('ARCHIVED') {
              @if (session.has('brands.archive')) {
                <button type="button" class="btn btn-primary" (click)="ask('restore')">
                  Recuperar
                </button>
              }
            }
          }
        </div>
      </div>

      <nav class="mt-4 border-b border-ink/15" aria-label="Ficha de la marca">
        <ul class="flex flex-wrap gap-x-1">
          @for (tab of tabs(); track tab.path) {
            <li>
              <a
                [routerLink]="tab.path"
                routerLinkActive="border-primary! text-primary"
                [routerLinkActiveOptions]="{ exact: true }"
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
      <div class="mt-6"><router-outlet /></div>

      @if (asking(); as action) {
        <sps-modal [heading]="actions[action].title" (dismissed)="asking.set(null)">
          <p>{{ actions[action].text }}</p>
          @if (action === 'publish' && brand.theme.checks.length) {
            <div class="alert border-warning/50 bg-warning/5">
              <p class="font-medium">Revisa sus colores antes de publicar:</p>
              <ul class="mt-1 list-disc pl-5">
                @for (check of brand.theme.checks; track check.code) {
                  <li>{{ check.message }}</li>
                }
              </ul>
            </div>
          }
          <div class="flex flex-wrap justify-end gap-2">
            <button type="button" class="btn btn-secondary" (click)="asking.set(null)">
              Cancelar
            </button>
            <button
              type="button"
              class="btn"
              [class]="actions[action].danger ? 'btn-danger' : 'btn-primary'"
              [disabled]="acting.pending()"
              (click)="confirm(brand, action)"
            >
              {{ actions[action].button }}
            </button>
          </div>
        </sps-modal>
      }
    }
  `,
})
export class BrandPage {
  protected readonly session = inject(Session);
  protected readonly store = inject(BrandStore);
  protected readonly status = BRAND_STATUS;
  protected readonly actions = ACTIONS;
  protected readonly acting = new Submission();
  protected readonly asking = signal<Action | null>(null);
  protected readonly tabs = computed(() => [
    { path: './datos', label: 'Datos' },
    { path: './aspecto', label: 'Aspecto' },
    { path: './secciones', label: 'Secciones' },
    { path: './destacados', label: 'Destacados' },
    ...(this.store.brand()?.priceCurrency === 'USD'
      ? [{ path: './tipo-de-cambio', label: 'Tipo de cambio' }]
      : []),
  ]);
  private readonly api = inject(CatalogApi);

  protected ask(action: Action): void {
    this.acting.clear();
    this.store.notice.set('');
    this.asking.set(action);
  }

  protected async confirm(brand: Brand, action: Action): Promise<void> {
    await this.acting.run(async () =>
      this.store.saved(await this.api.changeBrandStatus(brand, action), ACTIONS[action].done),
    );
    this.asking.set(null);
  }

  protected reload(): void {
    this.acting.clear();
    this.store.reload();
  }
}
