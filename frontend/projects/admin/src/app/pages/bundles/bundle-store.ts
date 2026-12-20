import { httpResource } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { BUNDLES, Bundle } from '../../core/bundle-api';

/** Combo abierto, compartido por el precio, los datos y las acciones de su ficha. */
@Injectable()
export class BundleStore {
  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')),
    { requireSync: true },
  );
  readonly resource = httpResource<Bundle>(() => `${BUNDLES}/${encodeURIComponent(this.id())}`);
  readonly bundle = computed(() => (this.resource.hasValue() ? this.resource.value() : undefined));
  readonly notice = signal('');

  saved(bundle: Bundle, notice: string): void {
    this.resource.set(bundle);
    this.notice.set(notice);
  }

  reload(): void {
    this.notice.set('');
    this.resource.reload();
  }
}
