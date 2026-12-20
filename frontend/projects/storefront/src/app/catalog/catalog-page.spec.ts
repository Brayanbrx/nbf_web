import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { flushSite } from '../testing';
import { ProductCard } from './catalog-api';

const CARD: ProductCard = {
  name: 'Producto de prueba',
  slug: 'producto-de-prueba',
  brand: { name: 'Marca', slug: 'marca' },
  price: '1234.50',
  currency: 'BOB',
  presentation: 'CAPSULES',
  netContent: '60 cápsulas',
  availability: 'OUT_OF_STOCK',
  image: null,
  imageAlt: 'Producto de prueba',
};

describe('CatalogPage', () => {
  async function open(url: string, items: ProductCard[], total = items.length) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes, withComponentInputBinding()),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const navigation = harness.navigateByUrl(url);
    await vi.waitFor(() => flushSite(http, [CARD.brand]));
    await vi.waitFor(() => http.expectOne('/api/v1/public/categories').flush([]));
    http.expectOne('/api/v1/public/wellness-goals').flush([]);
    const request = http.expectOne((req) => req.url === '/api/v1/public/products');
    request.flush({ items, page: 0, size: 24, total });
    await navigation;
    await harness.fixture.whenStable();
    return { element: harness.routeNativeElement!, http, harness, request: request.request };
  }

  it('muestra el precio, el estado y el enlace de cada producto', async () => {
    const { element } = await open('/productos', [CARD]);
    const card = element.querySelector('sp-product-grid li')!;
    expect(card.textContent).toContain('Bs 1.234,50');
    expect(card.textContent).toContain('Agotado');
    expect(card.querySelector('a')!.getAttribute('href')).toBe('/productos/producto-de-prueba');
  });

  it('marca los filtros de la dirección y deja quitarlos de uno en uno', async () => {
    const { element, request } = await open('/productos?marca=marca&precio-min=50', [CARD]);
    expect(request.params.get('brand')).toBe('marca');
    expect(element.querySelector<HTMLInputElement>('input[value=marca]')!.checked).toBe(true);
    const chips = [...element.querySelectorAll('[aria-label="Filtros aplicados"] a')];
    expect(chips.map((chip) => chip.getAttribute('href'))).toEqual([
      '/productos?precio-min=50',
      '/productos?marca=marca',
      '/productos',
    ]);
  });

  it('aplicar los filtros cambia la dirección y vuelve a la primera página', async () => {
    const { element, http, harness } = await open('/productos?pagina=2', [CARD], 30);
    element.querySelector<HTMLInputElement>('input[value=marca]')!.checked = true;
    element.querySelector<HTMLFormElement>('#filtros')!.requestSubmit();
    await vi.waitFor(() =>
      http
        .expectOne((req) => req.url === '/api/v1/public/products')
        .flush({ items: [], page: 0, size: 24, total: 0 }),
    );
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/productos?marca=marca');
    expect(element.textContent).toContain('No encontramos productos con esos filtros');
  });

  it('si la API no responde, ofrece reintentar', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes, withComponentInputBinding()),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const navigation = harness.navigateByUrl('/productos');
    await vi.waitFor(() => flushSite(http));
    await vi.waitFor(() =>
      http
        .expectOne((req) => req.url === '/api/v1/public/products')
        .flush('', { status: 503, statusText: 'Service Unavailable' }),
    );
    await navigation;
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement!.textContent).toContain('No pudimos cargar esta página');
  });
});
