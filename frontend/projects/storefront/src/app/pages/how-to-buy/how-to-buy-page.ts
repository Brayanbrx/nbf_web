import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { pageSeo } from '../../core/seo';
import { Site, whatsappUrl } from '../../core/site';
import { BuySteps } from './buy-steps';

@Component({
  selector: 'sp-how-to-buy-page',
  imports: [BuySteps, RouterLink],
  template: `
    <div class="wrap py-8 sm:py-12">
      <h1 class="text-headline font-bold text-primary">Cómo comprar</h1>
      <p class="mt-4 max-w-prose text-lg text-ink-muted">
        {{ site.texts().buyIntro }}
      </p>
      <h2 class="sr-only">Pasos</h2>
      <sp-buy-steps class="mt-10" />

      @if (site.texts().questions; as questions) {
        @if (questions.length) {
          <h2 class="mt-16 text-title font-bold text-primary">Preguntas frecuentes</h2>
          <div class="mt-6 max-w-3xl border-t border-ink/15">
            @for (item of questions; track $index) {
              <details class="disclosure">
                <summary>{{ item.title }}</summary>
                <p>{{ item.text }}</p>
              </details>
            }
          </div>
        }
      }
      <p class="mt-10 flex flex-wrap gap-3">
        <a routerLink="/productos" class="btn btn-primary">Ver productos</a>
        @if (site.settings().whatsapp; as number) {
          <a [href]="whatsappUrl(number)" rel="noopener" class="btn btn-secondary"
            >Preguntar por WhatsApp</a
          >
        }
      </p>
    </div>
  `,
})
export class HowToBuyPage {
  protected readonly site = inject(Site);
  protected readonly whatsappUrl = whatsappUrl;

  constructor() {
    pageSeo(() => ({
      title: 'Cómo comprar',
      description: this.site.texts().buyIntro,
      path: '/como-comprar',
    }));
  }
}
