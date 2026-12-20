import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ADMIN } from './api';
import { Availability } from './product-api';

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

/** Dichos desde quien atiende: qué falta hacer. */
export const ORDER_STATUS: Record<OrderStatus, string> = {
  PENDING_CONFIRMATION: 'Por confirmar',
  PENDING_ACCEPTANCE: 'Espera al cliente',
  CONFIRMED: 'Por cobrar',
  PAID: 'Por entregar',
  SHIPPED: 'Enviado',
  DELIVERED: 'Entregado',
  CANCELLED: 'Cancelado',
  EXPIRED: 'Vencido',
  REFUNDED: 'Devuelto',
};

/** `BANK`: por QR o transferencia, comprobado en el banco. */
export type PaymentMethod = 'BANK' | 'CASH';

export interface OrderSummary {
  id: string;
  reference: string;
  status: OrderStatus;
  createdAt: string;
  expiresAt: string | null;
  city: string;
  contactName: string | null;
  withAccount: boolean;
  products: number;
  subtotal: string;
  total: string | null;
}

/** Producto que llevaba un combo el día del pedido, con las unidades de cada combo. */
export interface BundlePart {
  name: string;
  brandName: string;
  sku: string;
  quantity: number;
}

export interface OrderItem {
  name: string;
  /** `null` en un combo. */
  brandName: string | null;
  sku: string;
  netContent: string | null;
  availability: Availability;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

/** Lo que pidió el cliente: un producto o un combo. `currentPrice` es `null` si ya no está en la tienda o si el combo cambió. */
export interface RequestedItem {
  productId: string | null;
  bundleId: string | null;
  name: string;
  brandName: string | null;
  sku: string;
  netContent: string | null;
  quantity: number;
  unitPrice: string;
  currentPrice: string | null;
  currentAvailability: Availability | null;
  components: BundlePart[];
  /** El combo ahora lleva otros productos: su precio de hoy no sirve para este pedido. */
  contentChanged: boolean;
}

export interface QuoteRevision {
  revision: number;
  items: OrderItem[];
  subtotal: string;
  shippingAmount: string;
  total: string;
  message: string | null;
  expiresAt: string;
  createdBy: string;
  createdAt: string;
  acceptedAt: string | null;
  replacedAt: string | null;
}

export interface Order {
  id: string;
  version: number;
  order: {
    reference: string;
    status: OrderStatus;
    createdAt: string;
    /** Plazo de la etapa actual: confirmar, aceptar o pagar. */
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
  };
  withAccount: boolean;
  linkExpiresAt: string | null;
  requested: RequestedItem[];
  /** De la más nueva a la más antigua. */
  quotes: QuoteRevision[];
  /** `null` sin el permiso para ver pagos. */
  payments:
    | {
        kind: 'PAYMENT' | 'REFUND';
        method: PaymentMethod;
        amount: string;
        bankReference: string | null;
        note: string | null;
        recordedBy: string;
        recordedAt: string;
      }[]
    | null;
  history: {
    status: OrderStatus;
    actorType: 'GUEST' | 'CUSTOMER' | 'ADMIN' | 'SYSTEM';
    actor: string | null;
    reason: string | null;
    createdAt: string;
  }[];
  qrReady: boolean;
}

export interface QuoteRequest {
  lines: { productId?: string; bundleId?: string; quantity: number }[];
  currentPrices: boolean;
  shippingAmount: string;
  message: string;
  reason: string;
}

export interface OrderRules {
  requestHours: number;
  quoteHours: number;
  paymentHours: number;
  accessDays: number;
  maxQuantity: number;
  maxProducts: number;
  nameRequired: boolean;
  phoneRequired: boolean;
  cashEnabled: boolean;
  /** Condiciones del efectivo que lee el cliente. */
  cashNote: string | null;
}

export interface OrderSettings {
  values: OrderRules;
  qrImageId: string | null;
  ordersWithOldQr: string[];
  version: number;
}

export const ORDER_SETTINGS = `${ADMIN}/settings/orders`;
const QR = `${ADMIN}/settings/qr`;

@Injectable({ providedIn: 'root' })
export class OrderApi {
  private readonly http = inject(HttpClient);

  quote({ id, version }: Order, quote: QuoteRequest) {
    return this.post<Order>(id, 'confirm', { ...quote, version });
  }

  /** Un paso del pedido. Cada ruta tiene su propio permiso. */
  act({ id, version }: Order, path: string, data: Record<string, string>) {
    return this.post<Order>(id, path, { ...data, version });
  }

  newLink({ id, version }: Order) {
    return this.post<{ token: string; order: Order }>(id, 'access-link', { version });
  }

  updateRules(rules: OrderRules, version: number) {
    return firstValueFrom(this.http.put<OrderSettings>(ORDER_SETTINGS, { ...rules, version }));
  }

  changeQr(imageId: string, currentPassword: string, version: number) {
    return firstValueFrom(this.http.put<OrderSettings>(QR, { imageId, currentPassword, version }));
  }

  qr(): Promise<Blob> {
    return firstValueFrom(this.http.get(QR, { responseType: 'blob' }));
  }

  private post<T>(id: string, path: string, body: object): Promise<T> {
    return firstValueFrom(this.http.post<T>(`${ADMIN}/orders/${id}/${path}`, body));
  }
}

/** Chat con el teléfono que dejó el cliente. Ocho dígitos son un número de Bolivia. */
export function customerChat(phone: string | null, text: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  const number = digits.length === 8 ? `591${digits}` : digits;
  return number.length >= 10 ? `https://wa.me/${number}?text=${encodeURIComponent(text)}` : null;
}
