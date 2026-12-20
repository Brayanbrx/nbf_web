import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { App } from '../app';
import { routes } from '../app.routes';
import { Availability } from '../catalog/catalog-api';
import { ORDER, SETTINGS, flushSite } from '../testing';

const QUOTE = '/api/v1/public/orders/quote';
const ORDERS = '/api/v1/public/orders';
const PRIVATE = '/api/v1/public/orders/private';
const ME = '/api/v1/customer/me';
const KEY = 'sp-cart';

const quote = (
  lines: [slug: string, quantity: number, availability?: Availability][],
  missing: string[] = [],
  missingBundles: string[] = [],
) => ({
  lines: lines.map(([slug, quantity, availability = 'AVAILABLE']) => ({
    type: 'PRODUCT',
    requested: slug,
    product: slug,
    name: `Producto ${slug}`,
    brand: { name: 'Marca', slug: 'marca' },
    netContent: null,
    image: null,
    imageAlt: '',
    availability,
    quantity,
    unitPrice: '10.00',
    lineTotal: `${quantity * 10}.00`,
    components: [],
  })),
  missing,
  missingBundles,
  subtotal: '20.00',
  currency: 'BOB',
});

describe('Carrito y envío del pedido', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<App>;
  const element = () => fixture.nativeElement as HTMLElement;
  const main = () => element().querySelector('main')!;
  const router = () => TestBed.inject(Router);
  const stored = () => JSON.parse(localStorage.getItem(KEY)!).items;

  function fillCart(...items: [string, number][]): void {
    const content = items.map(([id, quantity]) => ({ type: 'PRODUCT', id, quantity }));
    localStorage.setItem(KEY, JSON.stringify({ version: 1, items: content }));
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes, withComponentInputBinding()),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(App);
  });

  async function open(url: string): Promise<void> {
    const navigation = router().navigateByUrl(url);
    await vi.waitFor(() => flushSite(http, [], { whatsapp: '59170000000' }));
    await navigation;
    fixture.detectChanges();
  }

  async function next(url: string) {
    return vi.waitFor(() => {
      fixture.detectChanges();
      return http.expectOne(url);
    });
  }

  const shows = (text: string | RegExp) =>
    vi.waitFor(() => {
      fixture.detectChanges();
      expect(main().textContent!.replace(/\s+/g, ' ')).toMatch(text);
    });

  function button(text: string): HTMLButtonElement {
    const found = [...element().querySelectorAll('button')].find((b) =>
      b.textContent.trim().startsWith(text),
    );
    expect(found, text).toBeDefined();
    return found!;
  }

  function type(label: string, value: string): void {
    const id = [...main().querySelectorAll('label')].find((l) =>
      l.textContent.trim().startsWith(label),
    )!.htmlFor;
    const field = main().querySelector<HTMLInputElement>('#' + id)!;
    field.value = value;
    field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input'));
  }

  const send = () =>
    main()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));

  const anonymous = async () =>
    (await next(ME)).flush({ code: 'UNAUTHENTICATED' }, { status: 401, statusText: '' });

  /** Con el carrito cotizado y la ciudad escrita, listo para enviar como invitado. */
  async function readyToSend(url = '/checkout'): Promise<void> {
    await open(url);
    await anonymous();
    (await next(QUOTE)).flush(quote([['a', 2]]));
    await shows('Bs 20,00');
    type('Ciudad', ' La Paz ');
  }

  it('el carrito muestra los precios de la API y retira lo que ya no existe', async () => {
    fillCart(['a', 2], ['fuera', 1], ['b', 1]);
    await open('/carrito');
    const request = await next(QUOTE);
    expect(request.request.body).toEqual({
      items: [
        { product: 'a', quantity: 2 },
        { product: 'fuera', quantity: 1 },
        { product: 'b', quantity: 1 },
      ],
    });
    request.flush(
      quote(
        [
          ['a', 2],
          ['b', 1, 'OUT_OF_STOCK'],
        ],
        ['fuera'],
      ),
    );
    await shows('Quitamos un producto que ya no está en la tienda.');
    expect(stored().map((item: { id: string }) => item.id)).toEqual(['a', 'b']);
    (await next(QUOTE)).flush(
      quote([
        ['a', 2],
        ['b', 1, 'OUT_OF_STOCK'],
      ]),
    );
    await shows('«Producto b» está agotado');
    expect(main().querySelector('a[href="/checkout"]')).toBeNull();
    button('Quitar lo agotado').click();
    (await next(QUOTE)).flush(quote([['a', 2]]));
    await shows('Continuar');
    expect(element().querySelector('header [aria-label="Carrito, 2 unidades"]')).not.toBeNull();
  });

  it('si la API falla, conserva el carrito y ofrece consultar sin referencia', async () => {
    fillCart(['a', 2]);
    await open('/carrito');
    (await next(QUOTE)).flush(null, { status: 503, statusText: '' });
    await shows('No pudimos actualizar los precios');
    const link = [...main().querySelectorAll('a')].find((a) => a.textContent.includes('WhatsApp'))!;
    const text = new URL(link.href).searchParams.get('text')!;
    expect(text).toMatch(/• 2 × https?:\/\/.+\/productos\/a/);
    expect(text).not.toContain('Ref');
    expect(stored()).toHaveLength(1);
  });

  it('un invitado envía su pedido y el carrito se vacía solo al registrarse', async () => {
    fillCart(['a', 2]);
    await readyToSend();
    send();
    send();
    const request = await next(ORDERS);
    expect(request.request.body).toEqual({
      mode: 'GUEST',
      items: [{ product: 'a', quantity: 2, shownPrice: '10.00' }],
      city: 'La Paz',
      contactName: '',
      contactPhone: '',
      note: '',
      addressId: null,
    });
    expect(stored()).toHaveLength(1);
    request.flush({ reference: 'SP-7K2Q8', token: 'secreto' }, { status: 201, statusText: '' });
    const order = await next(PRIVATE);
    expect(order.request.headers.get('Authorization')).toBe('Bearer secreto');
    expect(router().url).toBe('/pedido#secreto');
    expect(stored()).toEqual([]);
    order.flush({ order: ORDER, accessExpiresAt: '2026-12-26T16:30:00Z' });
    await shows('Pedido SP-7K2Q8');
    const link = [...main().querySelectorAll('a')].find((a) => a.textContent.includes('WhatsApp'))!;
    expect(new URL(link.href).searchParams.get('text')).toContain('Ref: SP-7K2Q8');
    expect(link.href).not.toContain('secreto');
  });

  it('reintentar tras una falla usa la misma clave; cambiar el pedido, otra', async () => {
    fillCart(['a', 2]);
    await readyToSend();
    send();
    const first = await next(ORDERS);
    first.flush(null, { status: 504, statusText: '' });
    await shows('No pudimos registrar tu pedido');
    expect(stored()).toHaveLength(1);
    const keyOf = (request: typeof first) => request.request.headers.get('Idempotency-Key');
    expect(keyOf(first)).toMatch(/^[0-9a-f-]{36}$/);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('La Paz');

    button('Reintentar').click();
    const second = await next(ORDERS);
    expect(keyOf(second)).toBe(keyOf(first));
    second.flush(null, { status: 504, statusText: '' });
    await shows('No pudimos registrar tu pedido');
    type('Ciudad', 'Oruro');
    send();
    expect(keyOf(await next(ORDERS))).not.toBe(keyOf(first));
  });

  it('si algo cambió lo explica, actualiza los precios y espera otra confirmación', async () => {
    fillCart(['a', 2]);
    await readyToSend();
    send();
    (await next(ORDERS)).flush(
      {
        code: 'ORDER_CHANGED',
        detail: 'Algo cambió.',
        fieldErrors: [{ field: 'items[0]', message: '«Producto a» ahora cuesta Bs 12,00.' }],
      },
      { status: 409, statusText: '' },
    );
    const changed = quote([['a', 2]]);
    changed.lines[0].unitPrice = '12.00';
    (await next(QUOTE)).flush(changed);
    await shows('ahora cuesta Bs 12,00');
    http.expectNone(ORDERS);
    send();
    expect((await next(ORDERS)).request.body.items[0].shownPrice).toBe('12.00');
  });

  it('«Comprar ahora» envía solo ese producto y no toca el carrito', async () => {
    fillCart(['otro', 5]);
    await readyToSend('/checkout?producto=a&cantidad=2');
    send();
    const request = await next(ORDERS);
    expect(request.request.body.items).toHaveLength(1);
    request.flush({ reference: 'SP-7K2Q8', token: 'secreto' }, { status: 201, statusText: '' });
    await next(PRIVATE);
    expect(stored()).toEqual([{ type: 'PRODUCT', id: 'otro', quantity: 5 }]);
  });

  /** El combo «duo», que ahora está en «duo-nuevo». */
  const bundleQuote = () => {
    const result = quote([['duo', 2]], [], ['fuera']);
    const components = [{ name: 'Magnesio', brandName: 'Nativa', quantity: 3 }];
    const line = { type: 'BUNDLE', name: 'Dúo', product: 'duo-nuevo', brand: null, components };
    return { ...result, lines: [{ ...result.lines[0], ...line }] };
  };

  it('un combo va por el mismo carrito: muestra lo que lleva y sigue a su dirección nueva', async () => {
    const items = ['combo:duo', 'combo:fuera'].map((id) => ({ type: 'BUNDLE', id, quantity: 2 }));
    localStorage.setItem(KEY, JSON.stringify({ version: 1, items }));
    await open('/carrito');
    const request = await next(QUOTE);
    expect(request.request.body.items).toEqual([
      { bundle: 'duo', quantity: 2 },
      { bundle: 'fuera', quantity: 2 },
    ]);
    request.flush(bundleQuote());
    await shows('Quitamos un combo que ya no está en la tienda');
    const updated = await next(QUOTE);
    expect(updated.request.body.items).toEqual([{ bundle: 'duo-nuevo', quantity: 2 }]);
    const current = bundleQuote();
    updated.flush({
      ...current,
      lines: [{ ...current.lines[0], requested: 'duo-nuevo' }],
      missingBundles: [],
    });
    await shows(/Cada combo lleva: ?3 × Magnesio \(Nativa\)/);
    expect(main().querySelector('h2 a')!.getAttribute('href')).toBe('/combos/duo-nuevo');
    expect(stored()).toEqual([{ type: 'BUNDLE', id: 'combo:duo-nuevo', quantity: 2 }]);
  });

  it('«Comprar ahora» un combo lo envía como combo, con el precio que se vio', async () => {
    await open('/checkout?combo=duo&cantidad=2');
    await anonymous();
    (await next(QUOTE)).flush(bundleQuote());
    await shows('2 × Dúo');
    type('Ciudad', 'La Paz');
    send();
    const request = await next(ORDERS);
    expect(request.request.body.items).toEqual([
      { bundle: 'duo-nuevo', quantity: 2, shownPrice: '10.00' },
    ]);
  });

  it('con sesión usa la cuenta y sus direcciones; si la sesión se pierde, sigue como invitado', async () => {
    const ana = { name: 'Ana', email: 'ana@ejemplo.test', phone: '70000000' };
    fillCart(['a', 2]);
    await open('/checkout');
    (await next(ME)).flush(ana);
    (await next(QUOTE)).flush(quote([['a', 2]]));
    (await next('/api/v1/customer/addresses')).flush([
      { id: 'd1', label: 'Casa', city: 'Sucre', addressLine: 'Calle 1' },
    ]);
    await shows('Casa: Calle 1, Sucre');
    type('Dirección', 'd1');
    fixture.detectChanges();
    expect(main().textContent).not.toContain('Ciudad');
    send();
    (await next(ME)).flush(ana);
    const request = await next(ORDERS);
    expect(request.request.body).toMatchObject({
      mode: 'ACCOUNT',
      addressId: 'd1',
      city: '',
      contactName: 'Ana',
    });
    expect(request.request.body).not.toHaveProperty('customerId');
    request.flush(
      { code: 'UNAUTHENTICATED', detail: 'Tu sesión se cerró.' },
      { status: 401, statusText: '' },
    );
    await shows('Tu sesión se cerró.');
    await shows('Enviar pedido como invitado');
    expect(stored()).toHaveLength(1);
  });

  it('pide el nombre y el teléfono cuando el panel los exige', async () => {
    fillCart(['a', 1]);
    const orders = { ...SETTINGS.orders, nameRequired: true, phoneRequired: true };
    const navigation = router().navigateByUrl('/checkout');
    await vi.waitFor(() => flushSite(http, [], { orders }));
    await navigation;
    await anonymous();
    (await next(QUOTE)).flush(quote([['a', 1]]));
    await shows('Enviar pedido como invitado');
    expect(main().textContent!.match(/\(opcional\)/g)).toHaveLength(1);
    type('Ciudad', 'La Paz');
    send();
    fixture.detectChanges();
    expect(main().querySelectorAll('.field-error')).toHaveLength(2);
    http.expectNone(ORDERS);
  });

  it('si en otra pestaña entró otra persona, avisa antes de enviar', async () => {
    fillCart(['a', 2]);
    await open('/checkout');
    (await next(ME)).flush({ name: 'Ana', email: 'ana@ejemplo.test', phone: null });
    (await next(QUOTE)).flush(quote([['a', 2]]));
    (await next('/api/v1/customer/addresses')).flush([]);
    await shows('Bs 20,00');
    type('Ciudad', 'La Paz');
    send();
    (await next(ME)).flush({ name: 'Beto', email: 'beto@ejemplo.test', phone: null });
    await shows('Ahora está abierta la cuenta beto@ejemplo.test');
    http.expectNone(ORDERS);
  });

  it('un enlace sin token o vencido lo explica', async () => {
    await open('/pedido');
    await shows('Este enlace no abre ningún pedido');
    await router().navigateByUrl('/pedido#vencido');
    (await next(PRIVATE)).flush({ code: 'NOT_FOUND' }, { status: 404, statusText: '' });
    await shows('Este enlace no abre ningún pedido');
  });
});
