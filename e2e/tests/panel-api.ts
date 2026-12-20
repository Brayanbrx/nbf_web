import { Browser, Page, expect } from '@playwright/test';
import { csrfHeader, png, postAsPanel } from './support';

const ADMIN = '/api/v1/admin';

interface Saved {
  id: string;
  slug: string;
  version: number;
}

/** Prepara datos con la misma API y la misma sesión que usa el panel. */
export class PanelApi {
  constructor(
    private readonly page: Page,
    private readonly browser: Browser,
  ) {}

  async send<T = Saved>(method: 'POST' | 'PUT', path: string, data: object): Promise<T> {
    const response = await this.page.request.fetch(ADMIN + path, {
      method,
      data,
      headers: await csrfHeader(this.page),
    });
    expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
    return response.json();
  }

  async image(purpose: string, width: number, height: number, text: string): Promise<string> {
    const response = await postAsPanel(this.page, `${ADMIN}/media`, {
      purpose,
      file: {
        name: 'prueba.png',
        mimeType: 'image/png',
        buffer: await png(this.browser, width, height, text),
      },
    });
    expect(response.status()).toBe(201);
    return (await response.json()).id;
  }

  async publishBrand(brand: Saved, name: string): Promise<void> {
    const logoId = await this.image('LOGO', 400, 160, name);
    const { version } = await this.send('PUT', `/brands/${brand.id}`, {
      name,
      slug: brand.slug,
      description: 'Texto de prueba.',
      logoId,
      version: brand.version,
    });
    await this.send('POST', `/brands/${brand.id}/publish`, { version });
  }

  async product(
    brand: Saved,
    data: { name: string; slug: string; basePrice: string; categoryId: string } & Record<
      string,
      unknown
    >,
    photo: string,
  ): Promise<Saved> {
    const { basePrice, ...content } = data;
    const created = await this.send('POST', '/products', {
      brandId: brand.id,
      name: data.name,
      slug: data.slug,
      sku: data.slug.slice(-40).replace(/^-/, ''),
      basePrice,
    });
    const { version } = await this.send('PUT', `/products/${created.id}`, {
      sku: data.slug.slice(-40).replace(/^-/, ''),
      presentation: 'CAPSULES',
      availability: 'AVAILABLE',
      goalIds: [],
      images: [{ imageId: photo }],
      ...content,
      version: created.version,
    });
    return this.send('POST', `/products/${created.id}/publish`, { version });
  }

  /** Dos marcas publicadas con un producto cada una: a Bs 150 y a Bs 90,50. */
  async twoBrands(id: string) {
    const category = await this.send('POST', '/categories', {
      name: `Carrito ${id}`,
      slug: `carrito-${id}`,
    });
    const products = [];
    for (const [name, basePrice] of [
      ['Uno', '150'],
      ['Dos', '90.5'],
    ]) {
      const brandName = `Casa ${name} ${id}`;
      const slug = `casa-${name.toLowerCase()}-${id}`;
      const brand = await this.send('POST', '/brands', {
        name: brandName,
        slug,
        priceCurrency: 'BOB',
      });
      await this.publishBrand(brand, brandName);
      const photo = await this.image('PRODUCT', 700, 700, slug);
      const product = { name: `Artículo ${name} ${id}`, slug: `articulo-${slug}`, brandName };
      const { name: label, slug: address } = product;
      const saved = await this.product(
        brand,
        { name: label, slug: address, categoryId: category.id, basePrice },
        photo,
      );
      products.push({ ...product, id: saved.id });
    }
    return products;
  }
}
