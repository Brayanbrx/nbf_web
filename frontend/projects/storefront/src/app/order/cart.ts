import { Injectable, afterNextRender, computed, inject, signal } from '@angular/core';
import { Site } from '../core/site';

/**
 * Lo más que admite el sistema. Al leer lo guardado se aplica esto y no el límite del panel: si bajó, la persona
 * ve su carrito completo y el envío le explica qué reducir.
 */
const STORED_QUANTITY = 999;
const STORED_PRODUCTS = 100;

const KEY = 'sp-cart';
const VERSION = 1;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const BUNDLE = 'combo:';

/**
 * Lo único que se guarda. El `id` es la dirección en la tienda (slug), el identificador público; la de un combo
 * lleva delante `combo:` porque puede coincidir con la de un producto.
 */
export interface CartItem {
  type: 'PRODUCT' | 'BUNDLE';
  id: string;
  quantity: number;
}

export const bundleId = (slug: string) => BUNDLE + slug;
export const isBundle = (id: string) => id.startsWith(BUNDLE);
const slugOf = (id: string) => (isBundle(id) ? id.slice(BUNDLE.length) : id);

/** Su ficha en la tienda. */
export const pathOf = (id: string) => `/${isBundle(id) ? 'combos' : 'productos'}/${slugOf(id)}`;

/** Como lo espera la API. */
export const referenceOf = (id: string): { product: string } | { bundle: string } =>
  isBundle(id) ? { bundle: slugOf(id) } : { product: id };

export type AddResult = 'ADDED' | 'QUANTITY_LIMIT' | 'LINE_LIMIT';

/**
 * Carrito del navegador. Sobrevive a cerrar la página, a iniciar sesión y a las fallas del servidor. Nunca
 * guarda precios, nombres ni datos personales: el precio lo da la API cada vez que se muestra.
 */
@Injectable({ providedIn: 'root' })
export class Cart {
  private readonly site = inject(Site);
  /** `null` hasta leer el almacenamiento, que solo existe en el navegador. */
  private readonly state = signal<CartItem[] | null>(null);

  readonly limits = computed(() => this.site.settings().orders);
  readonly ready = computed(() => this.state() !== null);
  readonly items = computed(() => this.state() ?? []);
  readonly units = computed(() => this.items().reduce((sum, { quantity }) => sum + quantity, 0));
  /** Lo que cambió sin que la persona lo pidiera. Se muestra en el carrito. */
  readonly notices = signal<string[]>([]);

  constructor() {
    // Después del primer pintado: el HTML del servidor no sabe qué hay en el carrito.
    afterNextRender(() => {
      this.state.set(read());
      window.addEventListener('storage', (event) => {
        if (event.key === KEY || event.key === null) {
          this.state.set(read());
        }
      });
    });
  }

  quantityOf(id: string): number {
    return this.items().find((item) => item.id === id)?.quantity ?? 0;
  }

  add(id: string, quantity: number): AddResult {
    const { maxProducts, maxQuantity } = this.limits();
    const current = this.quantityOf(id);
    if (!current && this.items().length >= maxProducts) {
      return 'LINE_LIMIT';
    }
    this.set(id, current + quantity);
    return current + quantity > maxQuantity ? 'QUANTITY_LIMIT' : 'ADDED';
  }

  set(id: string, quantity: number): void {
    const item: CartItem = { type: typeOf(id), id, quantity: this.clamp(quantity) };
    const items = this.items();
    this.save(
      items.some((other) => other.id === id)
        ? items.map((other) => (other.id === id ? item : other))
        : [...items, item],
    );
  }

  remove(...ids: string[]): void {
    this.save(this.items().filter((item) => !ids.includes(item.id)));
  }

  clear(): void {
    this.notices.set([]);
    this.save([]);
  }

  /** El producto o el combo cambió de dirección. Si ya estaba con la nueva, se suman. */
  rename(from: string, to: string): void {
    const quantity = this.quantityOf(from) + this.quantityOf(to);
    this.save(
      this.items()
        .filter((item) => item.id !== to)
        .map((item) =>
          item.id === from ? { ...item, id: to, quantity: this.clamp(quantity) } : item,
        ),
    );
  }

  /** La cantidad más cercana que se puede pedir. */
  clamp(quantity: number): number {
    return clampTo(this.limits().maxQuantity, quantity);
  }

  private save(items: CartItem[]): void {
    this.state.set(items);
    try {
      localStorage.setItem(KEY, JSON.stringify({ version: VERSION, items }));
    } catch {
      // Sin almacenamiento (modo privado o lleno), el carrito dura lo que dure la página.
    }
  }
}

const typeOf = (id: string) => (isBundle(id) ? 'BUNDLE' : 'PRODUCT');

const clampTo = (max: number, quantity: number) =>
  Math.min(max, Math.max(1, Math.trunc(quantity) || 1));

/** Lo que no se entienda se descarta: otra versión, datos alterados o repetidos. */
function read(): CartItem[] {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (stored?.version !== VERSION || !Array.isArray(stored.items)) {
      return [];
    }
    const items = new Map<string, CartItem>();
    for (const item of stored.items) {
      if (
        typeof item?.id === 'string' &&
        item.type === typeOf(item.id) &&
        SLUG.test(slugOf(item.id)) &&
        Number.isInteger(item.quantity)
      ) {
        items.set(item.id, {
          type: item.type,
          id: item.id,
          quantity: clampTo(STORED_QUANTITY, item.quantity),
        });
      }
    }
    return [...items.values()].slice(0, STORED_PRODUCTS);
  } catch {
    return [];
  }
}
