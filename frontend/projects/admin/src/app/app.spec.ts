import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { WelcomePage } from './pages/welcome/welcome-page';

describe('WelcomePage', () => {
  it('consulta la API por ruta relativa y muestra su estado', async () => {
    TestBed.configureTestingModule({
      imports: [WelcomePage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(WelcomePage);
    TestBed.inject(HttpTestingController).expectOne('/api/v1/public/system/health').flush({ status: 'UP' });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="api-status"]')?.textContent).toContain('Operativa');
  });
});
