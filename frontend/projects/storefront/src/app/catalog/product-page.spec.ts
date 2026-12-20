import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { SITE_ORIGIN } from '../core/site-origin';
import { ProductDetail } from './catalog-api';
import { ProductData } from './catalog.resolvers';
import { ProductPage } from './product-page';

const photo = (name: string) => ({
  image: {
    width: 900,
    height: 900,
    sources: [
      { type: 'image/avif', width: 900, height: 900, url: `/media/${name}/900.avif` },
      { type: 'image/png', width: 900, height: 900, url: `/media/${name}/900.png` },
    ],
  },
  alt: `Foto ${name}`,
});

const PRODUCT: ProductDetail = {
  name: 'Producto de prueba',
  slug: 'producto-de-prueba',
  sku: 'PRU-1',
  brand: { name: 'Marca', slug: 'marca' },
  categories: [{ name: 'Suplementos', slug: 'suplementos' }],
  goals: [],
  price: '150.00',
  currency: 'BOB',
  availability: 'ON_REQUEST',
  presentation: 'POWDER',
  netContent: null,
  description: 'Texto del envase.\nSegunda línea </script><b>',
  ingredients: null,
  directions: null,
  warnings: null,
  allergens: null,
  images: [photo('a'), photo('b')],
  related: [],
};

describe('ProductPage', () => {
  async function render(data: ProductData | null) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter([]),
        { provide: SITE_ORIGIN, useValue: 'https://tienda.test' },
      ],
    });
    const fixture = TestBed.createComponent(ProductPage);
    fixture.componentRef.setInput('data', data);
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  const structured = () =>
    [...TestBed.inject(DOCUMENT).head.querySelectorAll('script[type="application/ld+json"]')].map(
      (script) => JSON.parse(script.textContent!),
    );

  it('muestra el precio y solo los textos que existen', async () => {
    const { element } = await render({ product: PRODUCT });
    expect(element.querySelector('[data-testid=price]')!.textContent).toContain('Bs 150,00');
    expect(element.textContent).toContain('A pedido');
    expect([...element.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['Descripción']);
    expect(element.querySelector('section b')).toBeNull();
  });

  it('cambia de foto y vuelve a la principal al abrir otro producto', async () => {
    const { element, fixture } = await render({ product: PRODUCT });
    const main = () => element.querySelector('section img')!.getAttribute('alt');
    element.querySelector<HTMLButtonElement>('[aria-label="Ver foto 2 de 2"]')!.click();
    await fixture.whenStable();
    expect(main()).toBe('Foto b');
    fixture.componentRef.setInput('data', {
      product: { ...PRODUCT, slug: 'otro', images: [...PRODUCT.images] },
    });
    await fixture.whenStable();
    expect(main()).toBe('Foto a');
  });

  it('publica datos estructurados con el precio y la disponibilidad reales, sin valoraciones', async () => {
    await render({ product: PRODUCT });
    const [product, breadcrumb] = structured();
    expect(product).toMatchObject({
      '@type': 'Product',
      sku: 'PRU-1',
      image: ['https://tienda.test/media/a/900.png', 'https://tienda.test/media/b/900.png'],
      offers: {
        price: '150.00',
        priceCurrency: 'BOB',
        availability: 'https://schema.org/BackOrder',
        url: 'https://tienda.test/productos/producto-de-prueba',
      },
    });
    expect(product).not.toHaveProperty('aggregateRating');
    expect(breadcrumb.itemListElement).toHaveLength(3);
  });

  it('distingue un producto que no existe de una falla temporal', async () => {
    const { element, fixture } = await render({ product: null });
    expect(element.textContent).toContain('No encontramos esta página');
    fixture.componentRef.setInput('data', null);
    await fixture.whenStable();
    expect(element.textContent).toContain('No pudimos cargar esta página');
    expect(structured()).toEqual([]);
  });
});
