import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ADMIN } from '../../core/api';
import { ContentPage } from '../../core/content-api';
import { LoadState } from '../../layout/load-state';

@Component({
  selector: 'spa-content-page',
  imports: [DatePipe, LoadState, RouterLink],
  template: `
    <h1 class="text-2xl font-semibold">Páginas legales</h1>
    <p class="mt-1 max-w-2xl text-ink-muted">
      Los textos iniciales son borradores. Revísalos y complétalos antes de publicarlos: aparecen en
      el pie de la tienda.
    </p>
    <div class="mt-6 max-w-2xl">
      <spa-load-state [resource]="pages" />
      @if (pages.hasValue()) {
        <ul class="divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10">
          @for (page of pages.value(); track page.slug) {
            <li class="flex items-center justify-between gap-4 px-4 py-2">
              <div class="min-w-0 break-words">
                <a [routerLink]="page.slug" class="btn-link">{{ page.title }}</a>
                <p class="text-sm text-ink-muted">
                  Última edición: {{ page.updatedAt | date: 'd/M/y, HH:mm' }}
                </p>
              </div>
              <span
                class="shrink-0 text-sm font-medium"
                [class.text-success]="page.published"
                [class.text-ink-muted]="!page.published"
                >{{ page.published ? 'Publicada' : 'Borrador' }}</span
              >
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class ContentListPage {
  protected readonly pages = httpResource<ContentPage[]>(() => `${ADMIN}/pages`);
}
