import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { reorderInto } from '../account/pages/order-page';
import { SETTINGS } from '../testing';
import { Site } from '../core/site';
import { Cart, bundleId, pathOf, referenceOf } from './cart';
import { ReorderLine } from './order-api';

const KEY = 'sp-cart';
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? 'null');
const product = (id: string, quantity: unknown) => ({ type: 'PRODUCT', id, quantity });
const bundle = (id: string, quantity: unknown) => ({ type: 'BUNDLE', id, quantity });

describe('Cart', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });
  afterEach(() => vi.restoreAllMocks());

  function open(): Cart {
    const cart = TestBed.inject(Cart);
    TestBed.tick();
    return cart;
  }

  it('guarda solo tipo, identificador y cantidad, con su versión', () => {
    const cart = open();
    expect(cart.add('magnesio', 2)).toBe('ADDED');
    cart.add('magnesio', 1);
    cart.add('omega', 1);
    expect(stored()).toEqual({
      version: 1,
      items: [product('magnesio', 3), product('omega', 1)],
    });
    expect(cart.units()).toBe(4);
    cart.remove('magnesio');
    expect(cart.items()).toEqual([product('omega', 1)]);
    cart.clear();
    expect(stored().items).toEqual([]);
  });

  it('respeta los límites de 99 unidades y 30 productos', () => {
    const cart = open();
    expect(cart.add('a', 98)).toBe('ADDED');
    expect(cart.add('a', 5)).toBe('QUANTITY_LIMIT');
    expect(cart.quantityOf('a')).toBe(99);
    for (let i = 1; i < 30; i++) {
      expect(cart.add(`p-${i}`, 1)).toBe('ADDED');
    }
    expect(cart.add('uno-mas', 1)).toBe('LINE_LIMIT');
    expect(cart.items()).toHaveLength(30);
    cart.set('a', 0);
    expect(cart.quantityOf('a')).toBe(1);
  });

  it('usa los límites del panel sin recortar en silencio lo que ya estaba', async () => {
    const items = [product('a', 50), product('b', 1), product('c', 1)];
    localStorage.setItem(KEY, JSON.stringify({ version: 1, items }));
    const http = TestBed.inject(HttpTestingController);
    const loaded = TestBed.inject(Site).load();
    const orders = { ...SETTINGS.orders, maxQuantity: 5, maxProducts: 2 };
    http.expectOne('/api/v1/public/settings').flush({ ...SETTINGS, orders });
    http.expectOne('/api/v1/public/brands').flush([]);
    await loaded;
    const cart = open();
    expect(cart.items()).toEqual(items);
    expect(cart.add('d', 1)).toBe('LINE_LIMIT');
    expect(cart.add('b', 5)).toBe('QUANTITY_LIMIT');
    expect(cart.quantityOf('b')).toBe(5);
    cart.set('a', 49);
    expect(cart.quantityOf('a')).toBe(5);
  });

  it.each([
    ['otra versión', { version: 2, items: [product('a', 1)] }, []],
    ['otra forma', { version: 1, items: 'a' }, []],
    [
      'datos alterados',
      {
        version: 1,
        items: [
          product('a', 500),
          product('a', 2),
          product('<b>', 1),
          product('b', '3'),
          { type: 'COMBO', id: 'c', quantity: 1 },
          bundle('sin-prefijo', 1),
          product('combo:c', 1),
          bundle('combo:<b>', 1),
          null,
        ],
      },
      [product('a', 2)],
    ],
  ])('descarta lo que no entiende: %s', (_, content, expected) => {
    localStorage.setItem(KEY, JSON.stringify(content));
    expect(open().items()).toEqual(expected);
  });

  it('un producto y un combo con la misma dirección son dos líneas', () => {
    const cart = open();
    cart.add('energia', 1);
    cart.add(bundleId('energia'), 2);
    const expected = [product('energia', 1), bundle('combo:energia', 2)];
    expect(stored().items).toEqual(expected);
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    expect(cart.items()).toEqual(expected);
    expect(expected.map(({ id }) => pathOf(id))).toEqual(['/productos/energia', '/combos/energia']);
    expect(expected.map(({ id }) => referenceOf(id))).toEqual([
      { product: 'energia' },
      { bundle: 'energia' },
    ]);
  });

  it('sigue funcionando sin almacenamiento o con contenido roto', () => {
    localStorage.setItem(KEY, '{roto');
    const cart = open();
    expect(cart.items()).toEqual([]);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('lleno');
    });
    cart.add('a', 1);
    expect(cart.units()).toBe(1);
  });

  it('recoge los cambios de otra pestaña', () => {
    const cart = open();
    localStorage.setItem(KEY, JSON.stringify({ version: 1, items: [product('a', 4)] }));
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    expect(cart.units()).toBe(4);
  });

  it('en el servidor no toca el almacenamiento', () => {
    vi.stubGlobal('ngServerMode', true);
    const read = vi.spyOn(Storage.prototype, 'getItem');
    const cart = open();
    expect(cart.ready()).toBe(false);
    expect(cart.items()).toEqual([]);
    expect(read).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('un producto que cambió de dirección se une al que ya estaba', () => {
    const cart = open();
    cart.add('viejo', 2);
    cart.add('otro', 1);
    cart.add('nuevo', 3);
    cart.rename('viejo', 'nuevo');
    expect(cart.items()).toEqual([product('nuevo', 5), product('otro', 1)]);
  });

  it('volver a comprar agrega lo disponible y explica las diferencias', () => {
    const cart = open();
    cart.add('igual', 1);
    const line = (name: string, changes: Partial<ReorderLine>): ReorderLine => ({
      type: 'PRODUCT',
      product: name.toLowerCase(),
      name,
      quantity: 2,
      previousPrice: '10.00',
      unitPrice: '10.00',
      availability: 'AVAILABLE',
      contentChanged: false,
      ...changes,
    });
    const lines = [
      line('Igual', {}),
      line('Subio', { unitPrice: '12.50' }),
      line('Agotado', { availability: 'OUT_OF_STOCK' }),
      line('Retirado', { product: null, unitPrice: null, availability: null }),
      line('Dúo', { type: 'BUNDLE', product: 'duo', unitPrice: '8.00', contentChanged: true }),
    ];
    expect(reorderInto(cart, lines)).toEqual({
      added: 3,
      notices: [
        '«Subio» ahora cuesta Bs 12,50 (antes, Bs 10,00).',
        '«Agotado» está agotado.',
        '«Retirado» ya no está en la tienda.',
        '«Dúo» ahora lleva otros productos y cuesta Bs 8,00. Revísalo antes de pedirlo.',
      ],
    });
    reorderInto(cart, lines);
    expect(cart.items()).toEqual([
      product('igual', 2),
      product('subio', 2),
      bundle('combo:duo', 2),
    ]);
  });
});
