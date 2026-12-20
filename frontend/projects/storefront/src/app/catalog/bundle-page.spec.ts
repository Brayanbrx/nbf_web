import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { SITE_ORIGIN } from '../core/site-origin';
import { BundlePage } from './bundle-page';
import { Bundle, BundleItem } from './catalog-api';
import { BundleData } from './catalog.resolvers';

const item = (name: string, brand: string, changes: Partial<BundleItem> = {}): BundleItem => ({
  name,
  slug: name.toLowerCase(),
  brand: { name: brand, slug: brand.toLowerCase() },
  netContent: null,
  quantity: 1,
  unitPrice: '100.00',
  availability: 'AVAILABLE',
  image: null,
  ...changes,
});

const BUNDLE: Bundle = {
  name: 'Combo energía',
  slug: 'energia',
  sku: 'COMBO-1',
  description: null,
  price: '219.90',
  separatePrice: '300.00',
  currency: 'BOB',
  availability: 'AVAILABLE',
  images: [],
  items: [item('Magnesio', 'Nativa', { quantity: 2 }), item('Creatina', 'Pulso')],
};

describe('BundlePage', () => {
  async function render(data: BundleData | null) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter([]),
        { provide: SITE_ORIGIN, useValue: 'https://tienda.test' },
      ],
    });
    const fixture = TestBed.createComponent(BundlePage);
    fixture.componentRef.setInput('data', data);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return { element, text: () => element.textContent.replace(/\s+/g, ' ') };
  }

  it('muestra lo que lleva, de qué marcas y cuánto se ahorra', async () => {
    const { element, text } = await render({ bundle: BUNDLE });
    expect(text()).toContain('Bs 219,90');
    expect(text()).toContain('Ahorras Bs 80,10. Por separado cuesta Bs 300,00.');
    expect(text()).toContain('2 × Magnesio Nativa');
    expect(element.querySelector('a[href="/productos/creatina"]')).not.toBeNull();
    const [data] = [
      ...TestBed.inject(DOCUMENT).head.querySelectorAll('script[type="application/ld+json"]'),
    ].map((script) => JSON.parse(script.textContent!));
    expect(data).toMatchObject({
      '@type': 'Product',
      description: '2 × Magnesio, 1 × Creatina',
      offers: { price: '219.90', url: 'https://tienda.test/combos/energia' },
    });
  });

  it('no habla de ahorro si cuesta lo mismo o más', async () => {
    const { text } = await render({ bundle: { ...BUNDLE, price: '300.00' } });
    expect(text()).not.toContain('Ahorras');
    expect(text()).not.toContain('Por separado');
  });

  it('agotado, dice qué producto falta y no deja pedirlo', async () => {
    const items = [
      item('Magnesio', 'Nativa'),
      item('Creatina', 'Pulso', { availability: 'OUT_OF_STOCK' }),
    ];
    const { element, text } = await render({
      bundle: { ...BUNDLE, availability: 'OUT_OF_STOCK', items },
    });
    expect(text()).toContain('«Creatina» está agotado.');
    expect(element.querySelector('sp-buy-box')).toBeNull();
  });

  it('un combo que no está a la venta no existe para la tienda', async () => {
    const { text } = await render({ bundle: null });
    expect(text()).toContain('No encontramos esta página');
  });
});
