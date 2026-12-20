import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Session } from '../../core/session';
import { CustomerPage } from './customer-page';
import { CustomersPage } from './customers-page';

const path = '/api/v1/admin/customers';
const customer = {
  id: 'abc',
  name: 'Ana',
  email: 'ana@saludplena.test',
  status: 'ACTIVE',
  version: 2,
  createdAt: '2026-12-19T12:00:00Z',
  erased: false,
};

function setup(...permissions: string[]) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      {
        provide: Session,
        useValue: {
          profile: () => ({ protectedRole: true }),
          has: (p: string) => permissions.includes(p),
        },
      },
    ],
  });
  return TestBed.inject(HttpTestingController);
}

describe('Clientes del panel', () => {
  it('busca sin exponer el correo en la URL y vuelve a la primera página', async () => {
    const http = setup('customers.read');
    const fixture = TestBed.createComponent(CustomersPage);
    const root: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne(path + '?page=0').flush({ items: [customer], page: 0, size: 1, total: 2 });
    await fixture.whenStable();
    root.querySelectorAll<HTMLButtonElement>('nav button')[1].click();
    fixture.detectChanges();
    http.expectOne(path + '?page=1').flush({ items: [customer], page: 1, size: 1, total: 2 });
    await fixture.whenStable();
    root.querySelector('input')!.value = customer.email;
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
    const search = http.expectOne(path + '/search?page=0');
    expect(search.request.method).toBe('POST');
    expect(search.request.body).toEqual({ query: customer.email });
    search.flush({ items: [], page: 0, size: 24, total: 0 });
    await fixture.whenStable();
    expect(root.textContent).toContain('Ninguna cuenta');
    http.verify();
  });

  it('con solo lectura de clientes no consulta pedidos ni muestra acciones', async () => {
    const http = setup('customers.read');
    const fixture = TestBed.createComponent(CustomerPage);
    fixture.componentRef.setInput('id', customer.id);
    fixture.detectChanges();
    http.expectOne(path + '/abc').flush(customer);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Ana');
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Pedidos de la cuenta');
    http.verify();
  });

  it('muestra pedidos y permite ir al detalle sin conceder cambios de estado', async () => {
    const http = setup('customers.read', 'orders.read');
    const fixture = TestBed.createComponent(CustomerPage);
    fixture.componentRef.setInput('id', customer.id);
    fixture.detectChanges();
    http.expectOne(path + '/abc').flush(customer);
    fixture.detectChanges();
    http.expectOne('/api/v1/admin/orders/by-customer/abc?page=0').flush({
      items: [
        {
          id: 'xyz',
          reference: 'SP-ABCDE',
          status: 'PAID',
          createdAt: customer.createdAt,
          total: '156.40',
        },
      ],
      page: 0,
      size: 24,
      total: 1,
    });
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Bs 156,40');
    expect(root.querySelector('li a')?.getAttribute('href')).toBe('/pedidos/xyz');
    expect(root.textContent).not.toContain('Desactivar cuenta');
    http.verify();
  });

  it('borra los datos solo de una cuenta desactivada y con la contraseña', async () => {
    HTMLDialogElement.prototype.showModal ??= () => undefined;
    const http = setup('customers.read', 'customers.disable');
    const fixture = TestBed.createComponent(CustomerPage);
    fixture.componentRef.setInput('id', customer.id);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const button = (text: string) =>
      [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
    http.expectOne(path + '/abc').flush({ ...customer, status: 'DISABLED' });
    await fixture.whenStable();
    button('Borrar datos personales')!.click();
    await fixture.whenStable();
    const password = root.querySelector<HTMLInputElement>('input[type=password]')!;
    password.value = 'mi clave';
    password.dispatchEvent(new Event('input'));
    button('Borrar datos')!.click();
    const request = http.expectOne(path + '/abc/erase');
    expect(request.request.body).toEqual({ currentPassword: 'mi clave', version: 2 });
    request.flush({ ...customer, name: 'Cuenta eliminada', status: 'DISABLED', erased: true });
    await vi.waitFor(() => expect(root.textContent).toContain('Datos personales borrados'));
    expect(button('Reactivar cuenta')).toBeUndefined();
    http.verify();
  });
});
