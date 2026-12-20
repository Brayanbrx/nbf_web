import { Component, computed, input } from '@angular/core';
import { PlainText } from 'shared';
import { pageSeo } from '../../core/seo';
import { Unavailable } from '../../layout/unavailable';
import { NotFoundPage } from '../not-found/not-found-page';
import { LegalData } from './legal.resolver';

@Component({
  selector: 'sp-legal-page',
  imports: [NotFoundPage, PlainText, Unavailable],
  template: `
    @if (page(); as page) {
      <article class="wrap py-8 sm:py-12">
        <h1 class="text-headline font-bold text-primary">{{ page.title }}</h1>
        <p class="mt-2 text-sm text-ink-muted">Última actualización: {{ updated() }}</p>
        <sps-plain-text class="mt-8" [text]="page.body" />
      </article>
    } @else if (data()) {
      <sp-not-found-page />
    } @else {
      <div class="wrap py-10"><sp-unavailable /></div>
    }
  `,
})
export class LegalPage {
  readonly data = input.required<LegalData | null>();
  protected readonly page = computed(() => this.data()?.page ?? null);
  /** Con la hora de Bolivia: el servidor y el navegador deben escribir el mismo día. */
  protected readonly updated = computed(() =>
    new Intl.DateTimeFormat('es-BO', { dateStyle: 'long', timeZone: 'America/La_Paz' }).format(
      new Date(this.page()?.updatedAt ?? 0),
    ),
  );

  constructor() {
    pageSeo(() => {
      const page = this.page();
      return page
        ? { title: page.title, path: `/legal/${page.slug}` }
        : { title: this.data() ? 'Página no encontrada' : 'Página no disponible' };
    });
  }
}
