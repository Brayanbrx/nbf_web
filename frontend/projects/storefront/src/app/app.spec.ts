import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HomePage } from './pages/home/home-page';

describe('HomePage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('muestra el estado operativo cuando la API responde UP', async () => {
    const fixture = TestBed.createComponent(HomePage);
    TestBed.inject(HttpTestingController).expectOne('/api/v1/public/system/health').flush({ status: 'UP' });
    await fixture.whenStable();
    const status = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="api-status"]');
    expect(status?.getAttribute('data-state')).toBe('up');
    expect(status?.textContent).toContain('Operativo');
  });

  it('muestra "No disponible" si la API falla, sin romper la página', async () => {
    const fixture = TestBed.createComponent(HomePage);
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/public/system/health')
      .flush('error', { status: 503, statusText: 'Service Unavailable' });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="api-status"]')?.textContent).toContain('No disponible');
    expect(el.querySelector('h1')?.textContent).toContain('Estamos preparando la tienda');
  });
});
