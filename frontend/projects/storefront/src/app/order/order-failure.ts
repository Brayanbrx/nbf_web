import { Component, computed, inject, input, output } from '@angular/core';
import { Problem } from 'shared';
import { Site, whatsappUrl } from '../core/site';
import { inquiryMessage } from './order-messages';

/**
 * El servidor no respondió. Se puede reintentar o consultar por WhatsApp, dejando claro que no hay ningún
 * pedido registrado.
 */
@Component({
  selector: 'sp-order-failure',
  template: `
    <div class="alert alert-error text-base" role="alert">
      @if (unavailable()) {
        <p class="font-semibold">{{ heading() }}</p>
        <p class="mt-1">
          Es un problema nuestro o de la conexión. Tus productos siguen guardados en este equipo.
        </p>
      } @else {
        <p>{{ problem().detail }}</p>
      }
      <div class="mt-3 flex flex-wrap gap-2">
        <button type="button" class="btn btn-primary" (click)="retry.emit()">Reintentar</button>
        @if (unavailable() && link(); as link) {
          <a [href]="link" target="_blank" rel="noopener" class="btn btn-secondary"
            >Consultar por WhatsApp</a
          >
        }
      </div>
    </div>
  `,
})
export class OrderFailure {
  readonly problem = input.required<Problem>();
  readonly heading = input.required<string>();
  readonly items = input.required<{ quantity: number; label: string }[]>();
  readonly retry = output<void>();
  private readonly site = inject(Site);

  protected readonly unavailable = computed(() => isUnavailable(this.problem()));
  protected readonly link = computed(() => {
    const number = this.site.settings().whatsapp;
    return number && whatsappUrl(number, inquiryMessage(this.site.name(), this.items()));
  });
}

export const isUnavailable = ({ status }: Problem) => status === 0 || status >= 500;
