import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SystemStatusService } from 'shared';
import { Session } from '../../core/session';
import { HomePage } from './home-page';

const path = '/api/v1/admin/orders/summary';
const interestPath = '/api/v1/admin/analytics/interest';
const noInterest = { whatsapp: [], searches: [] };
const counts = {
  pending: 7,
  awaitingAcceptance: 3,
  confirmed: 0,
  verifiedPayments: 21,
  publishedProducts: 15,
};

function open(...permissions: string[]) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: SystemStatusService, useValue: { health: () => of({ status: 'UP' }) } },
      {
        provide: Session,
        useValue: {
          profile: () => ({ fullName: 'Ana' }),
          has: (p: string) => permissions.includes(p),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(HomePage);
  fixture.detectChanges();
  return {
    fixture,
    http: TestBed.inject(HttpTestingController),
    root: fixture.nativeElement as HTMLElement,
  };
}

describe('Resumen de la tienda', () => {
  it('ofrece accesos a la configuración y los respaldos según el rol', () => {
    const { root } = open('settings.read', 'backups.read');
    const paths = Array.from(root.querySelectorAll('a'), (a) => a.getAttribute('href'));
    expect(paths).toEqual(['/ajustes', '/ajustes/textos', '/ajustes/pedidos', '/respaldos']);
  });

  it('omite la consulta sin permiso de analítica', () => {
    const { root, http } = open('orders.read');
    http.expectNone(path);
    http.expectNone(interestPath);
    expect(root.querySelector('section')).toBeNull();
    expect(root.textContent).toContain('Todos los pedidos');
  });

  it('muestra los cinco valores sin habilitar detalles a quien solo ve analítica', async () => {
    const { root, http, fixture } = open('analytics.read');
    http.expectOne(path).flush(counts);
    http.expectOne(interestPath).flush(noInterest);
    await fixture.whenStable();
    expect(
      Array.from(root.querySelectorAll('.tabular-nums'), (n) => n.textContent?.trim()),
    ).toEqual(['7', '3', '0', '21', '15']);
    expect(root.querySelector('a')).toBeNull();
    http.verify();
  });

  it('permite reintentar y abre los pedidos filtrados por estado', async () => {
    const { root, http, fixture } = open('analytics.read', 'orders.read');
    http.expectOne(interestPath).flush(noInterest);
    http.expectOne(path).flush({}, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    root.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
    fixture.detectChanges();
    http.expectOne(path).flush(counts);
    await fixture.whenStable();
    expect(Array.from(root.querySelectorAll('li a'), (a) => a.getAttribute('href'))).toEqual([
      '/pedidos?estado=PENDING_CONFIRMATION',
      '/pedidos?estado=PENDING_ACCEPTANCE',
      '/pedidos?estado=CONFIRMED',
    ]);
    http.verify();
  });

  it('muestra el interés aparte de los pedidos y las ventas', async () => {
    const { root, http, fixture } = open('analytics.read');
    http.expectOne(path).flush(counts);
    http.expectOne(interestPath).flush({
      whatsapp: [{ place: 'CART', hits: 12 }],
      searches: [{ term: 'colágeno', hits: 4 }],
    });
    await fixture.whenStable();
    const section = root.querySelector('[aria-labelledby="interest"]')!;
    expect(
      Array.from(section.querySelectorAll('li span'), (span) => span.textContent.trim()),
    ).toEqual(['Desde el carrito', '12', 'colágeno', '4']);
    expect(section.textContent).toContain('no cuentan como pedidos ni ventas');
  });
});
