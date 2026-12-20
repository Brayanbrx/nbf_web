import { httpResource } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { ADMIN } from '../../core/api';
import { Brand } from '../../core/catalog-api';

/** Marca abierta, compartida por las pestañas de su ficha. */
@Injectable()
export class BrandStore {
  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')),
    { requireSync: true },
  );
  readonly resource = httpResource<Brand>(() => `${ADMIN}/brands/${encodeURIComponent(this.id())}`);
  readonly brand = computed(() => (this.resource.hasValue() ? this.resource.value() : undefined));
  readonly notice = signal('');

  saved(brand: Brand, notice: string): void {
    this.resource.set(brand);
    this.notice.set(notice);
  }

  reload(): void {
    this.notice.set('');
    this.resource.reload();
  }
}
