import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DOCUMENT, inject, provideEnvironmentInitializer } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { BrandSection, Link } from './catalog/catalog-api';
import { BrandContext } from './core/brand-context';
import { Site, SiteSettings, SiteTitleStrategy, formatWhatsapp } from './core/site';
import { whatsappPlace } from './core/whatsapp-place';
import { brandSummary, flushSite } from './testing';

const NOVA: Link = { name: 'Nova', slug: 'nova' };
const ALMA: Link = { name: 'Alma', slug: 'alma' };
const PUBLIC = '/api/v1/public';

const section = (type: BrandSection['type'], title: string): BrandSection => ({
  type,
  title,
  body: type === 'STORY' ? 'Texto' : null,
  buttonLabel: null,
  imageAlt: null,
  desktopImage: null,
  mobileImage: null,
  items: type === 'FAQ' ? [{ question: '¿Uno?', answer: 'Dos.' }] : [],
});

describe('Tienda', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<App>;
  const element = () => fixture.nativeElement as HTMLElement;
  const color = () => element().style.getPropertyValue('--sp-color-primary');
  const flush = (path: string, body: object) =>
    vi.waitFor(() => http.expectOne((request) => request.url === PUBLIC + path).flush(body));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes, withComponentInputBinding()),
        { provide: TitleStrategy, useClass: SiteTitleStrategy },
        provideEnvironmentInitializer(() => void inject(BrandContext)),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(App);
  });

  async function open(
    url: string,
    brands: Link[],
    answers: Record<string, object> = {},
    settings: Partial<SiteSettings> = {},
  ) {
    const navigation = TestBed.inject(Router).navigateByUrl(url);
    await vi.waitFor(() => flushSite(http, brands, settings));
    for (const [path, body] of Object.entries(answers)) {
      await flush(path, body);
    }
    await navigation;
    await fixture.whenStable();
  }

  const HOME = {
    '/wellness-goals': [],
    '/featured-products': [],
    '/products': { items: [], page: 0, size: 8, total: 0 },
    '/bundles': [],
  };
  const CATALOG = {
    '/products': { items: [], page: 0, size: 24, total: 0 },
    '/categories': [],
    '/wellness-goals': [],
  };

  it('el nombre del sitio sale de los ajustes: título, encabezado y pie', async () => {
    await open('/', [], HOME, { siteName: 'Otro nombre', whatsapp: '59170000000' });
    expect(TestBed.inject(DOCUMENT).title).toBe('Suplementos y bienestar | Otro nombre');
    expect(element().querySelector('header a')!.textContent).toContain('Otro nombre');
    expect(element().querySelector('footer')!.textContent).toContain('+591 700 00000');
  });

  it('«Combos» solo está en el menú cuando hay alguno a la venta', async () => {
    const links = () =>
      [...element().querySelectorAll('header nav a, footer a')]
        .map((a) => a.getAttribute('href'))
        .filter((href) => href === '/combos');
    await open('/contacto', []);
    expect(links()).toHaveLength(0);
    TestBed.inject(Site)['state'].update((state) => ({
      ...state,
      settings: { ...state.settings, bundles: true },
    }));
    await fixture.whenStable();
    expect(links()).toHaveLength(3);
  });

  it('con una sola marca, «Marcas» abre su página', async () => {
    await open('/', [NOVA], HOME);
    const link = [...element().querySelectorAll('header nav a')].find(
      (a) => a.textContent.trim() === 'Marcas',
    );
    expect(link!.getAttribute('href')).toBe('/marcas/nova');
  });

  it('el catálogo se viste con la marca filtrada y vuelve a Salud Plena con ninguna o con dos', async () => {
    const router = TestBed.inject(Router);
    await open('/productos?marca=nova', [NOVA, ALMA], CATALOG);
    expect(color()).toBe('#7a1f3d');
    expect(element().querySelector('h1')!.textContent).toContain('Productos de Nova');

    for (const url of ['/productos?marca=nova&marca=alma', '/productos']) {
      const navigation = router.navigateByUrl(url);
      await flush('/products', CATALOG['/products']);
      await navigation;
      await fixture.whenStable();
      expect(color(), url).toBe('');
    }
  });

  it('la página de la marca respeta el orden del panel y completa lo que falta', async () => {
    const brand = {
      ...brandSummary(NOVA),
      description: 'Descripción',
      sections: [section('FAQ', 'Dudas'), section('STORY', 'Historia')],
    };
    await open('/marcas/nova', [NOVA, ALMA], {
      '/brands/nova': brand,
      '/brands/nova/featured-products': [],
      '/bundles': [],
      '/products': { items: [], page: 0, size: 8, total: 0 },
    });
    const headings = [...element().querySelectorAll('main h1, main h2')].map((h) =>
      h.textContent.trim(),
    );
    expect(headings).toEqual(['Nova', 'Dudas', 'Historia']);
    expect(color()).toBe('#7a1f3d');
    expect(element().querySelector('a[href="/"]')!.textContent).toContain('Volver a Salud Plena');
  });

  it('al abrir WhatsApp cuenta desde dónde, sin enviar nada más', async () => {
    const beacon = vi.fn<(url: string, body: Blob) => boolean>(() => true);
    vi.stubGlobal('navigator', { sendBeacon: beacon });
    await open('/contacto', [], {}, { whatsapp: '59170000000' });
    const link = element().querySelector<HTMLElement>('main a[href^="https://wa.me/"]')!;
    link.addEventListener('click', (event) => event.preventDefault());
    link.click();
    element().querySelector<HTMLElement>('h1')!.click();
    vi.unstubAllGlobals();
    expect(beacon).toHaveBeenCalledOnce();
    expect(beacon.mock.calls[0][0]).toBe(`${PUBLIC}/events/whatsapp`);
    expect(await beacon.mock.calls[0][1].text()).toBe('{"place":"CONTACT"}');
  });

  it('una página legal en borrador no existe para la tienda', async () => {
    const navigation = TestBed.inject(Router).navigateByUrl('/legal/terminos');
    await vi.waitFor(() => flushSite(http));
    await vi.waitFor(() =>
      http.expectOne(`${PUBLIC}/pages/terminos`).flush('', { status: 404, statusText: 'No' }),
    );
    await navigation;
    await fixture.whenStable();
    expect(element().querySelector('h1')!.textContent).toContain('No encontramos esta página');
  });

  it('los textos de la portada y de «Cómo comprar» son los del panel', async () => {
    await open('/', [], HOME);
    expect(element().querySelector('h1')!.textContent).toContain('Título de la portada');
    expect(element().querySelector('sp-buy-steps')!.textContent).toContain('En la tienda.');
    await TestBed.inject(Router).navigateByUrl('/como-comprar');
    await fixture.whenStable();
    expect(element().textContent).toContain('Así se compra.');
    expect(element().querySelector('details.disclosure')!.textContent).toContain('¿Tiene envío?');
  });

  it('si la API no responde, la portada se muestra sin productos', async () => {
    const navigation = TestBed.inject(Router).navigateByUrl('/');
    const down = { status: 503, statusText: 'Service Unavailable' };
    await vi.waitFor(() => http.expectOne(`${PUBLIC}/settings`).flush('', down));
    http.match(() => true).forEach((request) => !request.cancelled && request.flush('', down));
    await vi.waitFor(() => http.expectOne(`${PUBLIC}/wellness-goals`).flush('', down));
    await navigation;
    await fixture.whenStable();
    expect(element().querySelector('h1')).not.toBeNull();
    expect(element().querySelector('footer')).not.toBeNull();
  });
});

describe('formatWhatsapp', () => {
  it('separa los números bolivianos', () => {
    expect(formatWhatsapp('59170000000')).toBe('+591 700 00000');
    expect(formatWhatsapp('12025550100')).toBe('+12025550100');
  });
});

describe('whatsappPlace', () => {
  it('distingue las partes de la tienda', () => {
    expect(whatsappPlace('/pedido#token')).toBe('ORDER');
    expect(whatsappPlace('/mi-cuenta/pedidos/1?x=1')).toBe('ORDER');
    expect(whatsappPlace('/carrito')).toBe('CART');
    expect(whatsappPlace('/como-comprar')).toBe('HELP');
    expect(whatsappPlace('/productos/pedido')).toBe('OTHER');
  });
});
