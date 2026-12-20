import { Component, DOCUMENT, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PrivateOrder, orderOf, withToken } from './order-api';
import { formatDate } from './order-messages';
import { OrderView } from './order-view';

/**
 * Pedido abierto con su enlace privado: `/pedido#<token>`. Lo que va después de «#» no sale del navegador, así
 * que el token no llega a ningún registro del servidor (ADR-0009). A la API se envía en una cabecera.
 */
@Component({
  selector: 'sp-private-order-page',
  imports: [OrderView, RouterLink],
  template: `
    <div class="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      @if (notFound()) {
        <h1 class="text-headline font-bold text-primary">Este enlace no abre ningún pedido</h1>
        <p class="mt-4 max-w-prose text-lg text-ink-muted">
          Puede estar incompleto o haber vencido. Si pediste con tu cuenta, míralo en
          <a routerLink="/mi-cuenta/pedidos" class="link">Mis pedidos</a>. Si no, escríbenos con tu
          referencia.
        </p>
        <a routerLink="/contacto" class="btn btn-primary mt-6">Ver contacto</a>
      } @else if (problem()) {
        <h1 class="text-headline font-bold text-primary">No pudimos abrir tu pedido</h1>
        <p class="mt-4 text-lg text-ink-muted" role="alert">{{ problem()!.detail }}</p>
        <button type="button" class="btn btn-primary mt-6" (click)="request.reload()">
          Reintentar
        </button>
      } @else if (request.value(); as found) {
        <sp-order-view [order]="found.order" [access]="access()!" (changed)="request.reload()">
          <section class="mt-8" aria-labelledby="enlace">
            <h2 id="enlace" class="text-xl font-bold">Guarda este enlace</h2>
            <p class="mt-1 max-w-prose">
              Es la forma de volver a ver este pedido. Quien lo tenga también puede verlo. Sirve
              hasta el {{ date(found.accessExpiresAt) }}.
            </p>
            <p class="mt-1">
              <button type="button" class="btn-link" (click)="copy()">Copiar enlace</button>
              <span role="status" class="ml-3 text-success">{{ copied() }}</span>
            </p>
          </section>
        </sp-order-view>
      } @else {
        <p role="status" class="text-ink-muted">Cargando tu pedido…</p>
      }
    </div>
  `,
})
export class PrivateOrderPage {
  private readonly document = inject(DOCUMENT);
  protected readonly date = formatDate;
  private readonly token = toSignal(inject(ActivatedRoute).fragment);
  protected readonly access = computed(() => {
    const token = this.token();
    return token ? withToken(token) : undefined;
  });
  protected readonly request = orderOf<PrivateOrder>(this.access);
  protected readonly problem = this.request.problem;
  protected readonly notFound = computed(() => !this.token() || this.problem()?.status === 404);
  protected readonly copied = signal('');

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.document.location.href);
      this.copied.set('Enlace copiado.');
    } catch {
      this.copied.set('Cópialo desde la barra de direcciones.');
    }
  }
}
