import { Component, computed, input } from '@angular/core';
import { formatBs } from 'shared';
import { Bundle } from './catalog-api';

const cents = (amount: string) => Math.round(Number(amount) * 100);

/** Precio del combo y, solo si conviene, lo que se ahorra frente a comprar sus productos por separado. */
@Component({
  selector: 'sp-bundle-price',
  host: { class: 'block' },
  template: `
    <p
      class="font-bold"
      [class]="large() ? 'text-3xl text-primary' : 'text-xl'"
      data-testid="price"
    >
      {{ bs(bundle().price) }}
    </p>
    @if (saving(); as saving) {
      <p [class.text-sm]="!large()">
        Ahorras {{ saving }}.
        <span class="text-ink-muted">Por separado cuesta {{ bs(bundle().separatePrice) }}.</span>
      </p>
    }
  `,
})
export class BundlePrice {
  readonly bundle = input.required<Pick<Bundle, 'price' | 'separatePrice'>>();
  readonly large = input(false);
  protected readonly bs = formatBs;
  protected readonly saving = computed(() => {
    const { price, separatePrice } = this.bundle();
    const saved = cents(separatePrice) - cents(price);
    return saved > 0 ? formatBs((saved / 100).toFixed(2)) : null;
  });
}
