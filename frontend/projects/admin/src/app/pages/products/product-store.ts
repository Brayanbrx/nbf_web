import { httpResource } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { ADMIN } from '../../core/api';
import { Product, ProductOptions } from '../../core/product-api';

/** Producto abierto, compartido por el precio, los datos y las acciones de su ficha. */
@Injectable()
export class ProductStore {
  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')),
    { requireSync: true },
  );
  readonly resource = httpResource<Product>(
    () => `${ADMIN}/products/${encodeURIComponent(this.id())}`,
  );
  readonly product = computed(() => (this.resource.hasValue() ? this.resource.value() : undefined));
  readonly options = httpResource<ProductOptions>(() => `${ADMIN}/products/options`);
  readonly notice = signal('');

  saved(product: Product, notice: string): void {
    this.resource.set(product);
    this.notice.set(notice);
  }

  reload(): void {
    this.notice.set('');
    this.resource.reload();
  }
}
