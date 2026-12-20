import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Bundle } from '../../core/bundle-api';
import { Session } from '../../core/session';
import { BundlePage } from './bundle-page';

const PATH = '/api/v1/admin/bundles/1';

const item = (id: string, changes: Partial<Bundle['items'][number]> = {}) => ({
  productId: id,
  name: `Producto ${id}`,
  sku: id.toUpperCase(),
  brandName: 'Marca',
  status: 'PUBLISHED' as const,
  availability: 'AVAILABLE' as const,
  price: '10.10',
  visible: true,
  quantity: 2,
  ...changes,
});

const bundle = (changes: Partial<Bundle> = {}): Bundle => ({
  id: '1',
  name: 'Combo',
  slug: 'combo',
  sku: 'C-1',
  description: null,
  status: 'DRAFT',
  wasPublished: false,
  pricingMode: 'SUM_OF_ITEMS',
  fixedPrice: null,
  separatePrice: '20.20',
  price: '20.20',
  availability: 'AVAILABLE',
  visible: false,
  items: [item('a')],
  images: [],
  version: 3,
  ...changes,
});

describe('Combo en el panel', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<BundlePage>;
  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent!.replace(/\s+/g, ' ');

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function open(data: Bundle): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ id: '1' })) },
        },
        { provide: Session, useValue: { has: () => true } },
      ],
    });
    HTMLDialogElement.prototype.showModal ??= () => undefined;
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BundlePage);
    fixture.detectChanges();
    http.expectOne(PATH).flush(data);
    await settle();
  }

  const button = (label: string) =>
    [...element().querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent!.trim()) === label,
    )!;

  function write(label: string, value: string): void {
    const field = [...element().querySelectorAll('label')].find((l) =>
      l.textContent!.replace(/\s+/g, ' ').trim().startsWith(label),
    )!;
    const input = field.querySelector('input') ?? element().querySelector('#' + field.htmlFor)!;
    (input as HTMLInputElement).value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('arma el combo con productos de otra marca y suma sin errores de redondeo', async () => {
    await open(bundle());
    const search = element().querySelector<HTMLInputElement>('#buscar-producto')!;
    search.value = ' creatina ';
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    fixture.detectChanges();
    const found = http.expectOne((request) => request.url === '/api/v1/admin/products');
    expect(found.request.params.get('q')).toBe('creatina');
    const {
      productId: _,
      quantity: __,
      visible: ___,
      ...product
    } = item('b', {
      brandName: 'Otra',
      price: '0.10',
    });
    const taken = { ...product, id: 'a', name: 'Producto a' };
    found.flush({ items: [{ ...product, id: 'b' }, taken], page: 0, size: 30, total: 2 });
    await settle();
    expect(button('Añadir Producto a')).toBeUndefined();
    button('Añadir Producto b').click();
    await settle();
    write('Cantidad de Producto b', '3');
    expect(element().querySelector('[data-testid=separate]')!.textContent).toBe('Bs 20,50');

    button('Subir Producto b').click();
    await settle();
    button('Guardar combo').click();
    const request = http.expectOne(PATH);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      name: 'Combo',
      slug: 'combo',
      sku: 'C-1',
      description: '',
      items: [
        { productId: 'b', quantity: 3 },
        { productId: 'a', quantity: 2 },
      ],
      images: [],
      version: 3,
    });
    request.flush(bundle({ version: 4 }));
    await settle();
    expect(text()).toContain('Combo guardado.');
  });

  it('muestra junto a cada producto lo que rechaza el servidor y deja volver a intentar', async () => {
    await open(bundle());
    write('Nombre', 'Otro');
    button('Guardar combo').click();
    const message = '«Producto a» no se ve en la tienda. Publícalo o quítalo del combo.';
    http.expectOne(PATH).flush(
      {
        status: 400,
        code: 'VALIDATION_ERROR',
        detail: 'Revisa los datos.',
        fieldErrors: [{ field: 'items[0]', message }],
      },
      { status: 400, statusText: '' },
    );
    await settle();
    expect(element().querySelector('li .field-error')!.textContent).toBe(message);
    button('Guardar combo').click();
    http.expectOne(PATH).flush(bundle({ name: 'Otro', version: 4 }));
    await settle();
    expect(text()).toContain('Combo guardado.');
  });

  it('el precio fijo se guarda aparte y avisa si el combo no conviene', async () => {
    await open(bundle());
    const fixed = element().querySelector<HTMLInputElement>('input[value=FIXED_PRICE]')!;
    fixed.click();
    await settle();
    write('Precio del combo en Bs', '25,5');
    button('Guardar precio').click();
    const request = http.expectOne(`${PATH}/price`);
    expect(request.request.body).toEqual({
      pricingMode: 'FIXED_PRICE',
      fixedPrice: '25.5',
      version: 3,
    });
    request.flush(
      bundle({ pricingMode: 'FIXED_PRICE', fixedPrice: '25.50', price: '25.50', version: 4 }),
    );
    await settle();
    expect(element().querySelector('[data-testid=price]')!.textContent).toContain('Bs 25,50');
    expect(text()).toContain('cuesta más que comprar sus productos por separado');
  });

  it('explica por qué un combo publicado no se ve en la tienda', async () => {
    await open(
      bundle({
        status: 'PUBLISHED',
        items: [item('a'), item('b', { status: 'DRAFT', visible: false })],
      }),
    );
    expect(text()).toContain('porque tampoco se ve «Producto b»');
    button('Retirar de la tienda').click();
    await settle();
    expect(text()).toContain('¿Retirar este combo de la tienda?');
    [...element().querySelectorAll<HTMLButtonElement>('dialog button')].at(-1)!.click();
    http.expectOne(`${PATH}/unpublish`).flush(bundle({ version: 4 }));
    await settle();
    expect(text()).toContain('Combo retirado de la tienda.');
  });
});
