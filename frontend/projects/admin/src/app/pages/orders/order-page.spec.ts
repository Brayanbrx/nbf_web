import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Order, customerChat } from '../../core/order-api';
import { Session } from '../../core/session';
import { OrderPage } from './order-page';

const PATH = '/api/v1/admin/orders/1';

const order = (changes: Partial<Order['order']> = {}, data: Partial<Order> = {}): Order => ({
  id: '1',
  version: 4,
  order: {
    reference: 'SP-7K2Q8',
    status: 'PENDING_CONFIRMATION',
    createdAt: '2026-12-19T16:30:00Z',
    expiresAt: '2999-01-01T00:00:00Z',
    city: 'La Paz',
    contactName: 'Ana',
    contactPhone: '70000000',
    note: null,
    delivery: null,
    items: [],
    subtotal: '20.20',
    shippingAmount: null,
    total: null,
    ...changes,
  },
  withAccount: false,
  linkExpiresAt: '2999-01-01T00:00:00Z',
  requested: [
    {
      productId: 'a',
      bundleId: null,
      name: 'Producto A',
      brandName: 'Marca',
      sku: 'A-1',
      netContent: null,
      quantity: 2,
      unitPrice: '10.10',
      currentPrice: '12.50',
      currentAvailability: 'AVAILABLE',
      components: [],
      contentChanged: false,
    },
  ],
  quotes: [],
  payments: [],
  history: [
    {
      status: 'PENDING_CONFIRMATION',
      actorType: 'GUEST',
      actor: null,
      reason: null,
      createdAt: '2026-12-19T16:30:00Z',
    },
  ],
  qrReady: true,
  ...data,
});

describe('Pedido en el panel', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<OrderPage>;
  let permissions: string[];
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent!.replace(/\s+/g, ' ');
  const buttons = () =>
    [...element().querySelectorAll('section button')].map((b) => b.textContent!.trim());

  beforeEach(() => {
    permissions = ['orders.confirm', 'orders.cancel', 'orders.expire', 'payments.verify'];
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: Session,
          useValue: { has: (...all: string[]) => all.every((p) => permissions.includes(p)) },
        },
      ],
    });
    HTMLDialogElement.prototype.showModal ??= () => undefined;
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OrderPage);
    fixture.componentRef.setInput('id', '1');
  });

  async function open(data: Order): Promise<void> {
    fixture.detectChanges();
    http.expectOne(PATH).flush(data);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function click(label: string): void {
    [...element().querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!.click();
    fixture.detectChanges();
  }

  function type(label: string, value: string): void {
    const id = [...element().querySelectorAll('label')].find((l) =>
      l.textContent!.trim().startsWith(label),
    )!.htmlFor;
    const field = element().querySelector<HTMLInputElement>('#' + id)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function choose(label: string): void {
    [...element().querySelectorAll('label')]
      .find((l) => l.textContent!.trim() === label)!
      .querySelector('input')!
      .click();
    fixture.detectChanges();
  }

  const submit = () =>
    element()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
  const total = () => element().querySelector('[data-testid=quote-total]')!.textContent!.trim();

  it('cotiza con el total exacto, respetando los precios del pedido salvo que se elija lo contrario', async () => {
    await open(order());
    click('Preparar cotización');
    expect(total()).toBe('—');
    type('Costo del envío', '15,3');
    expect(total()).toBe('Bs 35,50');
    element().querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    fixture.detectChanges();
    expect(total()).toBe('Bs 40,30');
    type('Producto A', '1');
    expect(total()).toBe('Bs 27,80');
    submit();
    const request = http.expectOne(`${PATH}/confirm`);
    expect(request.request.body).toEqual({
      lines: [{ productId: 'a', quantity: 1 }],
      currentPrices: true,
      shippingAmount: '15.3',
      message: '',
      reason: '',
      version: 4,
    });
    request.flush(order({ status: 'PENDING_ACCEPTANCE', total: '27.80' }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('Falta que el cliente acepte');
  });

  it('un combo muestra lo que llevaba y se cotiza con su precio aunque después cambiara', async () => {
    const [product] = order().requested;
    const bundle = {
      ...product,
      productId: null,
      bundleId: 'b',
      name: 'Combo',
      brandName: null,
      currentPrice: null,
      currentAvailability: null,
      components: [{ name: 'Creatina', brandName: 'Pulso', sku: 'P-1', quantity: 3 }],
      contentChanged: true,
    };
    const item = { netContent: null, availability: 'AVAILABLE' as const, unitPrice: '10.10' };
    await open(
      order(
        { status: 'PENDING_ACCEPTANCE' },
        {
          requested: [product, { ...product, productId: 'c', brandName: 'Otra' }, bundle],
          quotes: [
            {
              revision: 1,
              // El mismo código en dos marcas: cada una conserva su cantidad.
              items: [
                {
                  ...item,
                  name: 'A',
                  brandName: 'Otra',
                  sku: 'A-1',
                  quantity: 7,
                  lineTotal: '70.70',
                },
                {
                  ...item,
                  name: 'Combo',
                  brandName: null,
                  sku: 'A-1',
                  quantity: 1,
                  lineTotal: '10.10',
                },
              ],
              subtotal: '80.80',
              shippingAmount: '0.00',
              total: '80.80',
              message: null,
              expiresAt: '2999-01-01T00:00:00Z',
              createdBy: 'Ana',
              createdAt: '2026-12-19T16:30:00Z',
              acceptedAt: null,
              replacedAt: null,
            },
          ],
        },
      ),
    );
    expect(text()).toContain('3 × Creatina (Pulso, P-1)');
    expect(text()).toContain('El combo cambió después del pedido');
    expect(text()).not.toContain('Ya no está en la tienda');
    click('Preparar cotización');
    expect(total()).toBe('Bs 80,80');
    submit();
    expect(http.expectOne(`${PATH}/confirm`).request.body.lines).toEqual([
      { productId: 'a', quantity: 0 },
      { productId: 'c', quantity: 7 },
      { bundleId: 'b', quantity: 1 },
    ]);
  });

  it('cambiar un total aceptado pide el motivo', async () => {
    await open(order({ status: 'CONFIRMED', total: '20.20' }));
    click('Preparar cotización');
    type('Costo del envío', '0');
    submit();
    fixture.detectChanges();
    expect(text()).toContain('Completa este campo.');
    http.expectNone(`${PATH}/confirm`);
  });

  it('ofrece solo los pasos del estado y de los permisos', async () => {
    await open(order({ status: 'CONFIRMED', total: '20.20' }));
    expect(buttons()).toEqual([
      'Registrar pago',
      'Preparar cotización',
      'Cancelar pedido',
      'Crear otro enlace',
    ]);
    permissions = ['payments.verify'];
    fixture.componentRef.setInput('id', '2');
    fixture.detectChanges();
    http
      .expectOne('/api/v1/admin/orders/2')
      .flush(order({ status: 'PAID', total: '20.20', expiresAt: null }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(buttons()).toEqual([]);
  });

  it('el pago envía el monto escrito y el rechazo se ve junto al campo', async () => {
    await open(order({ status: 'CONFIRMED', total: '1020.20' }));
    click('Registrar pago');
    type('Monto en Bs', '1020,2');
    submit();
    fixture.detectChanges();
    expect(text()).toContain('Elige una opción.');
    http.expectNone(`${PATH}/payments/verify`);

    choose('Con QR');
    type('Número de operación del banco', 'OP-1');
    choose('En efectivo');
    expect(text()).not.toContain('Número de operación');
    submit();
    const request = http.expectOne(`${PATH}/payments/verify`);
    expect(request.request.body).toEqual({
      method: 'CASH',
      amount: '1020.2',
      note: '',
      version: 4,
    });
    request.flush(
      {
        status: 400,
        code: 'VALIDATION_ERROR',
        detail: 'Revisa los datos.',
        fieldErrors: [{ field: 'amount', message: 'El abono debe ser de Bs 1.020,20 exactos.' }],
      },
      { status: 400, statusText: '' },
    );
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element().querySelector('.field-error')!.textContent).toContain('1.020,20 exactos');
  });

  it('el chat usa el teléfono del cliente, con el código de Bolivia si falta', () => {
    expect(customerChat('7000 0000', 'Hola & más')).toBe(
      'https://wa.me/59170000000?text=Hola%20%26%20m%C3%A1s',
    );
    expect(customerChat('+54 9 11 5555 5555', 'Hola')).toContain('wa.me/5491155555555');
    expect(customerChat(null, 'Hola')).toBeNull();
    expect(customerChat('22000', 'Hola')).toBeNull();
  });
});
