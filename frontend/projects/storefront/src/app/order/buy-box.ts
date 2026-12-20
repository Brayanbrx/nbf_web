import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ProductDetail } from '../catalog/catalog-api';
import { Cart, bundleId } from './cart';
import { countOf } from './order-messages';
import { QuantityField } from './quantity-field';

/** Cantidad y compra en la ficha de un producto o de un combo que se puede pedir. */
@Component({
  selector: 'sp-buy-box',
  imports: [QuantityField, RouterLink],
  host: { class: 'block' },
  template: `
    @if (product().availability === 'ON_REQUEST') {
      <p class="max-w-prose text-ink-muted">
        {{
          bundle()
            ? 'No tenemos completo este combo, pero podemos conseguirlo.'
            : 'No lo tenemos ahora, pero podemos conseguirlo.'
        }}
        Te decimos cuánto tarda antes de que pagues.
      </p>
    }
    <div class="mt-4 flex flex-wrap items-center gap-3">
      <sp-quantity [label]="'Cantidad de ' + product().name" [(value)]="quantity" />
      <button type="button" class="btn btn-primary grow sm:grow-0" (click)="add()">
        Agregar al carrito
      </button>
      <button type="button" class="btn btn-secondary grow sm:grow-0" (click)="buyNow()">
        Comprar ahora
      </button>
    </div>
    <p role="status" class="mt-2 min-h-11 content-center">
      @if (result(); as result) {
        {{ result }} <a routerLink="/carrito" class="btn-link">Ver carrito</a>
      }
    </p>
  `,
})
export class BuyBox {
  readonly product = input.required<Pick<ProductDetail, 'name' | 'slug' | 'availability'>>();
  /** `product` es un combo. */
  readonly bundle = input(false);
  private readonly cart = inject(Cart);
  private readonly router = inject(Router);
  protected readonly quantity = linkedSignal({
    source: () => this.product().slug,
    computation: () => 1,
  });
  /** Aviso del último intento de agregarlo. */
  readonly result = signal('');

  add(quantity = this.quantity()): void {
    const { maxProducts, maxQuantity } = this.cart.limits();
    const messages = {
      ADDED: 'Agregado a tu carrito.',
      QUANTITY_LIMIT: `Puedes pedir hasta ${countOf(maxQuantity, 'unidad', 'unidades')} de cada ${this.bundle() ? 'combo' : 'producto'}.`,
      LINE_LIMIT: `Tu carrito ya tiene ${countOf(maxProducts, 'producto distinto', 'productos distintos')}, el máximo por pedido.`,
    };
    const { slug } = this.product();
    this.result.set(messages[this.cart.add(this.bundle() ? bundleId(slug) : slug, quantity)]);
  }

  /** Va solo con este producto: el carrito queda como estaba. */
  protected buyNow(): void {
    void this.router.navigate(['/checkout'], {
      queryParams: {
        [this.bundle() ? 'combo' : 'producto']: this.product().slug,
        cantidad: this.quantity(),
      },
    });
  }
}
