import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { App } from '../app';
import { routes } from '../app.routes';
import { ORDER, flushSite } from '../testing';
import { OrderDetail } from './order-api';

const PRIVATE = '/api/v1/public/orders/private';
const FUTURE = '2999-01-01T12:00:00Z';

const quoted = (changes: Partial<OrderDetail> = {}): OrderDetail => ({
  ...ORDER,
  status: 'PENDING_ACCEPTANCE',
  expiresAt: FUTURE,
  shippingAmount: '20.00',
  total: '410.00',
  quote: { revision: 2, message: 'Sale mañana', changes: ['«Producto A»: 1 en lugar de 2.'] },
  ...changes,
});

describe('Seguimiento del pedido', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<App>;
  const main = () => (fixture.nativeElement as HTMLElement).querySelector('main')!;
  const text = () => main().textContent!.replace(/\s+/g, ' ');

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes, withComponentInputBinding()),
      ],
    });
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: () => 'blob:qr', revokeObjectURL: vi.fn() }),
    );
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(App);
    const navigation = TestBed.inject(Router).navigateByUrl('/pedido#secreto');
    await vi.waitFor(() => flushSite(http, [], { whatsapp: '59170000000' }));
    await navigation;
  });
  afterEach(() => vi.unstubAllGlobals());

  async function next(url: string) {
    return vi.waitFor(() => {
      fixture.detectChanges();
      return http.expectOne(url);
    });
  }

  const shows = (expected: string) =>
    vi.waitFor(() => {
      fixture.detectChanges();
      expect(text()).toContain(expected);
    });

  async function answer(order: OrderDetail): Promise<void> {
    const request = await next(PRIVATE);
    expect(request.request.headers.get('Authorization')).toBe('Bearer secreto');
    request.flush({ order, accessExpiresAt: FUTURE });
  }

  const click = (label: string) =>
    [...main().querySelectorAll('button')].find((b) => b.textContent.includes(label))!.click();

  it('muestra qué cambió, acepta la revisión que se ve y después pide el QR', async () => {
    await answer(quoted());
    await shows('Revisa el total');
    expect(text()).toContain('Sale mañana');
    expect(text()).toContain('«Producto A»: 1 en lugar de 2.');
    expect(main().querySelector('[data-testid=amount]')!.textContent).toContain('410,00');
    http.expectNone(`${PRIVATE}/qr`);

    click('Aceptar el total');
    const accept = await next(`${PRIVATE}/accept-quote`);
    expect(accept.request.body).toEqual({ revision: 2 });
    expect(accept.request.headers.get('Authorization')).toBe('Bearer secreto');
    accept.flush({});
    await answer(quoted({ status: 'CONFIRMED' }));

    const qr = await next(`${PRIVATE}/qr`);
    expect(qr.request.headers.get('Authorization')).toBe('Bearer secreto');
    qr.flush(new Blob(['png']));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(main().querySelector<HTMLImageElement>('[data-testid=qr]')!.src).toBe('blob:qr');
    });
    await fixture.whenStable();
    http.expectNone(`${PRIVATE}/qr`);
    const receipt = [...main().querySelectorAll('a')].find((a) =>
      a.textContent.includes('Enviar comprobante'),
    )!;
    const message = new URL(receipt.href).searchParams.get('text')!;
    expect(message).toContain('SP-7K2Q8');
    expect(message.replace(/\s/g, ' ')).toContain('Bs 410,00');
    expect(message).not.toContain('secreto');
  });

  it('ofrece pagar en efectivo con las condiciones del panel', async () => {
    await answer(quoted({ status: 'CONFIRMED' }));
    (await next(`${PRIVATE}/qr`)).flush(new Blob(['png']));
    await shows('con QR o en efectivo');
    expect(text()).toContain('Solo en La Paz.');
    const link = main().querySelector<HTMLAnchorElement>('[data-testid=cash] a')!;
    const message = new URL(link.href).searchParams.get('text')!.replace(/\s/g, ' ');
    expect(message).toContain('quiero pagar en efectivo el pedido SP-7K2Q8: Bs 410,00');
    expect(message).not.toContain('secreto');
  });

  it('si el vendedor cambió la cotización, lo dice y muestra la nueva', async () => {
    await answer(quoted());
    await shows('Revisa el total');
    click('Aceptar el total');
    (await next(`${PRIVATE}/accept-quote`)).flush(
      { status: 409, code: 'QUOTE_CHANGED', detail: 'Te enviamos otra cotización.' },
      { status: 409, statusText: '' },
    );
    await answer(quoted({ total: '450.00', quote: { revision: 3, message: null, changes: [] } }));
    await shows('Te enviamos otra cotización.');
    expect(main().querySelector('[data-testid=amount]')!.textContent).toContain('450,00');
  });

  it('si el QR no carga, lo pide otra vez solo cuando la persona quiere', async () => {
    await answer(quoted({ status: 'CONFIRMED' }));
    (await next(`${PRIVATE}/qr`)).flush(new Blob(), { status: 503, statusText: '' });
    await shows('Volver a cargar el QR');
    await fixture.whenStable();
    http.expectNone(`${PRIVATE}/qr`);
    click('Volver a cargar el QR');
    (await next(`${PRIVATE}/qr`)).flush(new Blob(['png']));
    await shows('Descargar QR');
  });

  it('pasado el plazo no ofrece aceptar ni pagar', async () => {
    await answer(quoted({ status: 'CONFIRMED', expiresAt: '2020-01-01T00:00:00Z' }));
    await shows('Pasó el plazo para pagar');
    http.expectNone(`${PRIVATE}/qr`);
  });

  it('al volver a la pestaña se actualiza; si falla, conserva lo que había', async () => {
    await answer(quoted({ status: 'PAID', expiresAt: null }));
    await shows('Pagado');
    document.dispatchEvent(new Event('visibilitychange'));
    (await next(PRIVATE)).flush(null, { status: 503, statusText: '' });
    await shows('Pagado');
    document.dispatchEvent(new Event('visibilitychange'));
    const history = [
      { status: 'PAID' as const, createdAt: ORDER.createdAt, note: null },
      { status: 'SHIPPED' as const, createdAt: ORDER.createdAt, note: 'Guía 123' },
    ];
    await answer(quoted({ status: 'SHIPPED', expiresAt: null, history }));
    await shows('Guía 123');
  });
});
