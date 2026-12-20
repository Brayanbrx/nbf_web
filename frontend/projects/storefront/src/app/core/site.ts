import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ResolveFn, RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BrandSummary, CatalogApi } from '../catalog/catalog-api';

const DEFAULT_NAME = 'Salud Plena Bolivia';

/** Reglas de los pedidos, configurables en el panel. El servidor las vuelve a comprobar. */
export interface OrderRules {
  /** Unidades de un mismo producto. */
  maxQuantity: number;
  /** Productos distintos en un pedido. */
  maxProducts: number;
  nameRequired: boolean;
  phoneRequired: boolean;
  /** Además del QR, se puede pagar en efectivo. */
  cashEnabled: boolean;
  cashNote: string | null;
}

export interface TextItem {
  title: string;
  text: string;
}

/** Textos de la portada y de «Cómo comprar». */
export interface StoreTexts {
  heroTitle: string;
  heroText: string;
  buyIntro: string;
  steps: TextItem[];
  questions: TextItem[];
}

/** Ajustes públicos del panel. Lo que está vacío no se muestra. */
export interface SiteSettings {
  siteName: string;
  /** Con código de país y solo dígitos. */
  whatsapp: string | null;
  email: string | null;
  city: string | null;
  address: string | null;
  openingHours: string | null;
  about: string | null;
  facebookUrl: string | null;
  instagramUrl: string | null;
  tiktokUrl: string | null;
  orders: OrderRules;
  /** Páginas legales publicadas. */
  pages: { title: string; slug: string }[];
  /** Hay combos a la venta. */
  bundles: boolean;
  texts: StoreTexts;
}

/** Con esto la tienda se sostiene aunque la API no responda. */
const FALLBACK: SiteSettings = {
  siteName: DEFAULT_NAME,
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
    cashEnabled: false,
    cashNote: null,
  },
  pages: [],
  bundles: false,
  texts: {
    heroTitle: 'Tu bienestar, en las marcas que elijas',
    heroText: 'Suplementos y cuidado personal con precios en bolivianos y pedidos por WhatsApp.',
    buyIntro:
      'Eliges en la tienda y lo coordinamos por WhatsApp. Pagas recién cuando sabes el total.',
    steps: [],
    questions: [],
  },
};

/** Lo común a todas las páginas: nombre, contacto y marcas publicadas. */
@Injectable({ providedIn: 'root' })
export class Site {
  private readonly http = inject(HttpClient);
  private readonly catalog = inject(CatalogApi);
  private loaded = false;
  private readonly state = signal({ settings: FALLBACK, brands: [] as BrandSummary[] });

  readonly settings = computed(() => this.state().settings);
  readonly texts = computed(() => this.settings().texts);
  readonly brands = computed(() => this.state().brands);
  readonly name = computed(() => this.settings().siteName);
  /** El logo lleva escrito el nombre: si en el panel se cambia, se usa el isotipo con el nombre nuevo. */
  readonly logoHasName = computed(() => this.name() === DEFAULT_NAME);
  /** Con una sola marca, «Marcas» lleva directo a ella. */
  readonly brandsPath = computed(() => {
    const [first, ...others] = this.brands();
    return first && !others.length ? `/marcas/${first.slug}` : '/marcas';
  });

  /** Una vez por visita. Si falla, se vuelve a intentar en la página siguiente. */
  async load(): Promise<void> {
    if (this.loaded) {
      return;
    }
    try {
      const [settings, brands] = await Promise.all([
        firstValueFrom(this.http.get<SiteSettings>('/api/v1/public/settings')),
        this.catalog.brands(),
      ]);
      this.state.set({ settings, brands });
      this.loaded = true;
    } catch {
      // La página se muestra con los datos de respaldo.
    }
  }
}

export const siteResolver: ResolveFn<boolean> = async () => {
  await inject(Site).load();
  return true;
};

/** Completa el `title` de las rutas con el nombre del sitio. Las demás usan `pageSeo`. */
@Injectable()
export class SiteTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly site = inject(Site);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const title = this.buildTitle(snapshot);
    if (title) {
      this.title.setTitle(`${title} | ${this.site.name()}`);
    }
  }
}

/** Abre el chat; con `text`, deja el mensaje escrito para que la persona lo envíe. */
export const whatsappUrl = (number: string, text?: string) =>
  `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

/** 59170000000 → +591 700 00000. Los números de otros países van sin separar. */
export const formatWhatsapp = (number: string) =>
  `+${number.replace(/^591(\d{3})(\d{5})$/, '591 $1 $2')}`;
