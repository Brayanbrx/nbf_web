import { provideHttpClient } from '@angular/common/http';
import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Seo, toJsonLd } from './seo';
import { SITE_ORIGIN } from './site-origin';

describe('Seo', () => {
  const head = () => TestBed.inject(DOCUMENT).head;
  const content = (selector: string) => head().querySelector(selector)?.getAttribute('content');

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), { provide: SITE_ORIGIN, useValue: 'https://tienda.test' }],
    });
  });
  afterEach(() => TestBed.inject(Seo).clear());

  it('describe la página con direcciones absolutas', () => {
    TestBed.inject(Seo).set({
      title: 'Producto',
      description: 'Texto',
      path: '/productos/producto',
      image: { url: '/media/a/1200.png', alt: 'Frasco' },
    });
    expect(TestBed.inject(DOCUMENT).title).toBe('Producto | Salud Plena Bolivia');
    expect(head().querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(
      'https://tienda.test/productos/producto',
    );
    expect(content('meta[property="og:image"]')).toBe('https://tienda.test/media/a/1200.png');
    expect(content('meta[name=robots]')).toBeUndefined();
  });

  it('sin dirección canónica no se indexa, y no quedan restos de la página anterior', () => {
    const seo = TestBed.inject(Seo);
    seo.set({ title: 'Uno', path: '/uno', description: 'Uno', structuredData: [{ a: 1 }] });
    seo.set({ title: 'Dos' });
    expect(content('meta[name=robots]')).toBe('noindex, follow');
    expect(content('meta[name=description]')).toBeUndefined();
    expect(head().querySelector('link[rel=canonical]')).toBeNull();
    expect(head().querySelector('script[type="application/ld+json"]')).toBeNull();
  });

  it('un texto no puede salir del script de datos estructurados', () => {
    const json = toJsonLd({ name: '</script><script>alert(1)</script>' });
    expect(json).not.toContain('<');
    expect(JSON.parse(json).name).toBe('</script><script>alert(1)</script>');
  });
});
