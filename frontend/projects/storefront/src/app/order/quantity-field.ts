import { Component, computed, inject, input, model } from '@angular/core';
import { Cart } from './cart';

@Component({
  selector: 'sp-quantity',
  host: { class: 'inline-block' },
  template: `
    <div
      role="group"
      class="inline-flex items-center rounded-brand border border-ink/50 bg-surface"
      [attr.aria-label]="label()"
    >
      <button
        type="button"
        class="grid size-11 cursor-pointer place-items-center text-xl text-primary disabled:cursor-not-allowed disabled:opacity-40"
        aria-label="Quitar uno"
        [disabled]="value() <= 1"
        (click)="value.set(value() - 1)"
      >
        −
      </button>
      <input
        #field
        type="text"
        inputmode="numeric"
        maxlength="3"
        autocomplete="off"
        class="h-11 w-10 bg-transparent text-center font-medium"
        aria-label="Cantidad"
        [value]="value()"
        (change)="write(field)"
      />
      <button
        type="button"
        class="grid size-11 cursor-pointer place-items-center text-xl text-primary disabled:cursor-not-allowed disabled:opacity-40"
        aria-label="Agregar uno"
        [disabled]="value() >= max()"
        (click)="value.set(value() + 1)"
      >
        +
      </button>
    </div>
  `,
})
export class QuantityField {
  readonly value = model.required<number>();
  /** Nombra el producto, para quien no ve la pantalla. */
  readonly label = input.required<string>();
  private readonly cart = inject(Cart);
  protected readonly max = computed(() => this.cart.limits().maxQuantity);

  /** Lo que no sea una cantidad válida vuelve a la anterior. */
  protected write(field: HTMLInputElement): void {
    if (/^\d+$/.test(field.value)) {
      this.value.set(this.cart.clamp(Number(field.value)));
    }
    field.value = String(this.value());
  }
}
