import { HttpClient, httpResource } from '@angular/common/http';
import {
  DOCUMENT,
  DestroyRef,
  Injectable,
  Signal,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MediaImage, toProblem } from 'shared';
import { Availability, Link } from '../catalog/catalog-api';
import { bundleId, referenceOf } from './cart';

const ORDERS = '/api/v1/public/orders';
export const OWN_ORDERS = '/api/v1/customer/orders';

/** Cómo se llega a un pedido: con el enlace privado o con la cuenta. Lo demás es igual. */
export interface OrderAccess {
  url: string;
  headers: Record<string, string>;
}

export const withToken = (token: string): OrderAccess => ({
  url: `${ORDERS}/private`,
  headers: { Authorization: `Bearer ${token}` },
});

export const withAccount = (id: string): OrderAccess => ({
  url: `${OWN_ORDERS}/${encodeURIComponent(id)}`,
  headers: {},
});

export type OrderStatus =
  | 'PENDING_CONFIRMATION'
  | 'PENDING_ACCEPTANCE'
  | 'CONFIRMED'
  | 'PAID'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REFUNDED';

/** Producto que lleva un combo. `quantity` son las unidades en cada combo. */
export interface BundlePart {
  name: string;
  brandName: string;
  quantity: number;
}

/** Los importes son texto decimal en bolivianos. */
export interface QuoteLine {
  type: 'PRODUCT' | 'BUNDLE';
  /** Lo que se envió, como está en el carrito; difiere de `product` si cambió de dirección. */
  requested: string;
  product: string;
  name: string;
  /** `null` en un combo: la marca la lleva cada producto. */
  brand: Link | null;
  netContent: string | null;
  image: MediaImage | null;
  imageAlt: string;
  availability: Availability;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  components: BundlePart[];
}

/** Con los `id` del carrito. */
export interface Quote {
  lines: QuoteLine[];
  /** Ya no están en la tienda. */
  missing: string[];
  /** Sin contar lo agotado. */
  subtotal: string;
  currency: string;
}

export interface OrderRequest {
  mode: 'GUEST' | 'ACCOUNT';
  items: { product?: string; bundle?: string; quantity: number; shownPrice: string }[];
  city: string;
  contactName: string;
  contactPhone: string;
  note: string;
  addressId: string | null;
}

export interface OrderItem {
  name: string;
  brandName: string | null;
  sku: string;
  netContent: string | null;
  availability: Availability;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  /** Lo que llevaba el combo al pedirlo; vacío en un producto. */
  components: BundlePart[];
}

export interface OrderDetail {
  reference: string;
  status: OrderStatus;
  createdAt: string;
  expiresAt: string | null;
  city: string;
  contactName: string | null;
  contactPhone: string | null;
  note: string | null;
  delivery: {
    recipient: string;
    address: string;
    reference: string | null;
    phone: string | null;
  } | null;
  items: OrderItem[];
  subtotal: string;
  shippingAmount: string | null;
  total: string | null;
  currency: string;
  /** Cotización vigente del vendedor. `changes` la compara con lo que se pidió. */
  quote: { revision: number; message: string | null; changes: string[] } | null;
  history: { status: OrderStatus; createdAt: string; note: string | null }[];
}

/** El plazo de la etapa actual ya pasó, aunque el estado todavía no haya cambiado. */
export const isOverdue = ({ expiresAt }: OrderDetail) =>
  !!expiresAt && Date.parse(expiresAt) <= Date.now();

export interface PrivateOrder {
  order: OrderDetail;
  accessExpiresAt: string;
}

export interface OrderSummary {
  id: string;
  reference: string;
  status: OrderStatus;
  createdAt: string;
  products: number;
  subtotal: string;
  total: string | null;
  currency: string;
}

export interface ReorderLine {
  type: 'PRODUCT' | 'BUNDLE';
  /** `null` si ya no está en la tienda. */
  product: string | null;
  name: string;
  quantity: number;
  previousPrice: string;
  unitPrice: string | null;
  availability: Availability | null;
  /** El combo ahora lleva otros productos u otras cantidades. */
  contentChanged: boolean;
}

const ATTEMPT = 'sp-order-attempt';

@Injectable({ providedIn: 'root' })
export class OrderApi {
  private readonly http = inject(HttpClient);

  /**
   * Registra el pedido. La clave del intento se conserva mientras no haya respuesta, también si se recarga la
   * página: reintentar lo mismo nunca crea otro pedido. Se guarda un resumen irreversible, no los datos.
   */
  async register(request: OrderRequest): Promise<{ reference: string; token: string }> {
    const key = await attemptKey(request);
    const registered = await firstValueFrom(
      this.http.post<{ reference: string; token: string }>(ORDERS, request, {
        headers: { 'Idempotency-Key': key },
      }),
    );
    this.forgetAttempt();
    return registered;
  }

  /** El próximo envío será un pedido distinto. */
  forgetAttempt(): void {
    sessionStorage.removeItem(ATTEMPT);
  }

  accept({ url, headers }: OrderAccess, revision: number): Promise<unknown> {
    return firstValueFrom(this.http.post(`${url}/accept-quote`, { revision }, { headers }));
  }

  /** Solo responde con el total aceptado y el plazo vigente. */
  qr({ url, headers }: OrderAccess): Promise<Blob> {
    return firstValueFrom(this.http.get(`${url}/qr`, { headers, responseType: 'blob' }));
  }

  reorder(id: string): Promise<ReorderLine[]> {
    return firstValueFrom(
      this.http.post<ReorderLine[]>(
        `${OWN_ORDERS}/${encodeURIComponent(id)}/reorder-preview`,
        null,
      ),
    );
  }
}

async function attemptKey(request: OrderRequest): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify(request));
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  const [storedDigest, storedKey] = (sessionStorage.getItem(ATTEMPT) ?? '').split(' ');
  if (storedDigest === digest && storedKey) {
    return storedKey;
  }
  const key = crypto.randomUUID();
  sessionStorage.setItem(ATTEMPT, `${digest} ${key}`);
  return key;
}

/**
 * Un pedido abierto. Se vuelve a pedir al regresar a la pestaña: mientras la persona conversa por WhatsApp, el
 * vendedor puede haberlo cambiado. Si esa actualización falla, queda lo último que se vio.
 */
export function orderOf<T>(access: Signal<OrderAccess | undefined>) {
  const request = httpResource<T>(access);
  const document = inject(DOCUMENT);
  const destroyed = inject(DestroyRef);
  const value = linkedSignal<{ access?: OrderAccess; value?: T }, T | undefined>({
    source: () => ({
      access: access(),
      value: request.hasValue() ? request.value() : undefined,
    }),
    computation: (current, previous) =>
      current.value ?? (previous?.source.access === current.access ? previous?.value : undefined),
  });
  afterNextRender(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible' && value()) {
        request.reload();
      }
    };
    document.addEventListener('visibilitychange', refresh);
    destroyed.onDestroy(() => document.removeEventListener('visibilitychange', refresh));
  });
  return {
    value: value.asReadonly(),
    problem: computed(() => {
      const error = request.error();
      const problem = error ? toProblem(error) : null;
      // 401 y 404: el enlace o la sesión dejaron de servir, así que tampoco debe verse lo anterior.
      return problem && (!value() || [401, 404].includes(problem.status)) ? problem : null;
    }),
    reload: () => request.reload(),
  };
}

/** En la API, productos y combos van en campos distintos; aquí, con el mismo `id` que en el carrito. */
function withCartIds(response: unknown): Quote {
  const { lines, missing, missingBundles, ...rest } = response as Quote & {
    missingBundles: string[];
  };
  return {
    ...rest,
    lines: lines.map((line) =>
      line.type === 'BUNDLE'
        ? { ...line, requested: bundleId(line.requested), product: bundleId(line.product) }
        : line,
    ),
    missing: [...missing, ...missingBundles.map(bundleId)],
  };
}

/** Precios vigentes de lo que se quiere pedir. Al cambiar las cantidades conserva los anteriores hasta tener los nuevos. */
export function quoteOf(items: Signal<{ id: string; quantity: number }[]>) {
  const request = httpResource<Quote>(
    () =>
      items().length
        ? {
            url: `${ORDERS}/quote`,
            method: 'POST',
            body: { items: items().map(({ id, quantity }) => ({ ...referenceOf(id), quantity })) },
          }
        : undefined,
    { parse: withCartIds },
  );
  return {
    value: linkedSignal<Quote | undefined, Quote | null>({
      source: () => (request.hasValue() ? request.value() : undefined),
      computation: (quote, previous) => quote ?? previous?.value ?? null,
    }).asReadonly(),
    problem: computed(() => {
      const error = request.error();
      return error ? toProblem(error) : null;
    }),
    loading: request.isLoading,
    reload: () => request.reload(),
  };
}
