import { HttpTestingController } from '@angular/common/http/testing';
import { BrandSummary, Link } from './catalog/catalog-api';
import { SiteSettings } from './core/site';
import { OrderDetail } from './order/order-api';

/** Datos de prueba comunes. Solo lo usan los archivos .spec. */
export const SETTINGS: SiteSettings = {
  siteName: 'Salud Plena Bolivia',
  whatsapp: null,
  email: null,
  city: null,
  address: null,
  openingHours: null,
  about: null,
  facebookUrl: null,
  instagramUrl: null,
  tiktokUrl: null,
  orders: {
    maxQuantity: 99,
    maxProducts: 30,
    nameRequired: false,
    phoneRequired: false,
    cashEnabled: true,
    cashNote: 'Solo en La Paz.',
  },
  pages: [],
  bundles: false,
  texts: {
    heroTitle: 'Título de la portada',
    heroText: 'Texto de la portada.',
    buyIntro: 'Así se compra.',
    steps: [{ title: 'Elige', text: 'En la tienda.' }],
    questions: [{ title: '¿Tiene envío?', text: 'Sí.' }],
  },
};

export const brandSummary = ({ name, slug }: Link): BrandSummary => ({
  name,
  slug,
  tagline: null,
  logo: null,
  theme: {
    primaryColor: '#7a1f3d',
    secondaryColor: '#d98c2b',
    accentColor: '#f2c14e',
    backgroundColor: '#fffaf5',
    textColor: '#2a1a1f',
    font: 'SERIF',
    radius: 'LARGE',
    favicon: null,
  },
});

/** Responde lo que toda página pide primero: ajustes y marcas. */
export function flushSite(
  http: HttpTestingController,
  brands: Link[] = [],
  settings: Partial<SiteSettings> = {},
): void {
  http.expectOne('/api/v1/public/settings').flush({ ...SETTINGS, ...settings });
  http.expectOne('/api/v1/public/brands').flush(brands.map(brandSummary));
}

export const orderItem = (
  name: string,
  quantity: number,
  unitPrice: string,
  lineTotal: string,
) => ({
  name,
  brandName: 'Marca 1',
  sku: 'X',
  netContent: null,
  availability: 'AVAILABLE' as const,
  quantity,
  unitPrice,
  lineTotal,
  components: [],
});

export const ORDER: OrderDetail = {
  reference: 'SP-7K2Q8',
  status: 'PENDING_CONFIRMATION',
  createdAt: '2026-12-19T16:30:00Z',
  expiresAt: '2026-12-22T16:30:00Z',
  city: 'La Paz',
  contactName: null,
  contactPhone: '70000000',
  note: 'Llamar antes',
  delivery: null,
  items: [
    orderItem('Producto A', 2, '150.00', '300.00'),
    orderItem('Niño & Cía #1', 1, '90.00', '90.00'),
  ],
  subtotal: '390.00',
  shippingAmount: null,
  total: null,
  currency: 'BOB',
  quote: null,
  history: [{ status: 'PENDING_CONFIRMATION', createdAt: '2026-12-19T16:30:00Z', note: null }],
};
