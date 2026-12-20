import { DOCUMENT, DestroyRef, Injectable, effect, inject } from '@angular/core';
import { Meta, MetaDefinition, Title } from '@angular/platform-browser';
import { Site } from './site';
import { SITE_ORIGIN } from './site-origin';

/** Para compartir las páginas que no tienen una foto propia. */
const DEFAULT_IMAGE = '/brand/compartir.png';

export interface PageSeo {
  title: string;
  description?: string;
  /** Dirección canónica, sin origen. Sin ella la página no se indexa. */
  path?: string;
  type?: 'website' | 'product';
  image?: { url: string; alt: string };
  price?: { amount: string; currency: string };
  structuredData?: object[];
}

/** Título, metadatos, dirección canónica y datos estructurados de la página abierta. */
@Injectable({ providedIn: 'root' })
export class Seo {
  private readonly document = inject(DOCUMENT);
  private readonly meta = inject(Meta);
  private readonly title = inject(Title);
  private readonly origin = inject(SITE_ORIGIN);
  private readonly site = inject(Site);

  set(page: PageSeo): void {
    this.clear();
    const siteName = this.site.name();
    this.title.setTitle(`${page.title} | ${siteName}`);
    const url = page.path === undefined ? undefined : this.absolute(page.path);
    const image = page.image ?? { url: DEFAULT_IMAGE, alt: siteName };
    this.tags({
      description: page.description,
      robots: url ? undefined : 'noindex, follow',
      'twitter:card': 'summary_large_image',
    });
    this.properties({
      'og:site_name': siteName,
      'og:locale': 'es_BO',
      'og:type': page.type ?? 'website',
      'og:title': page.title,
      'og:description': page.description,
      'og:url': url,
      'og:image': this.absolute(image.url),
      'og:image:alt': image.alt,
      'product:price:amount': page.price?.amount,
      'product:price:currency': page.price?.currency,
    });
    if (url) {
      const link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      link.setAttribute('href', url);
      this.append(link);
    }
    for (const data of page.structuredData ?? []) {
      const script = this.document.createElement('script');
      script.setAttribute('type', 'application/ld+json');
      script.textContent = toJsonLd(data);
      this.append(script);
    }
  }

  clear(): void {
    this.document.head.querySelectorAll('[data-seo]').forEach((element) => element.remove());
  }

  absolute(path: string): string {
    return new URL(path, this.origin).href;
  }

  /** Ruta desde el inicio hasta la página, para los datos estructurados. */
  breadcrumb(crumbs: { name: string; path: string }[]): object {
    return {
      '@type': 'BreadcrumbList',
      itemListElement: [{ name: 'Inicio', path: '/' }, ...crumbs].map((crumb, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: crumb.name,
        item: this.absolute(crumb.path),
      })),
    };
  }

  private tags(values: Record<string, string | undefined>): void {
    this.add(Object.entries(values).map(([name, content]) => ({ name, content })));
  }

  private properties(values: Record<string, string | undefined>): void {
    this.add(Object.entries(values).map(([property, content]) => ({ property, content })));
  }

  private add(tags: { name?: string; property?: string; content: string | undefined }[]): void {
    this.meta.addTags(
      tags
        .filter((tag) => tag.content)
        .map((tag) => ({ ...tag, 'data-seo': '' }) as MetaDefinition),
      true,
    );
  }

  private append(element: HTMLElement): void {
    element.setAttribute('data-seo', '');
    this.document.head.appendChild(element);
  }
}

/** Los textos los escribe el personal: sin «<» no pueden cerrar el script ni abrir otro. */
export function toJsonLd(data: object): string {
  return JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c');
}

/** Mantiene los metadatos al día mientras la página está abierta y los retira al salir. */
export function pageSeo(page: () => PageSeo): void {
  const seo = inject(Seo);
  effect(() => seo.set(page()));
  inject(DestroyRef).onDestroy(() => seo.clear());
}
