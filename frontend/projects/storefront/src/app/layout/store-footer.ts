import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrandContext } from '../core/brand-context';
import { Site, formatWhatsapp, whatsappUrl } from '../core/site';

/** Solo aparece lo que está escrito en los ajustes del panel. */
@Component({
  selector: 'sp-store-footer',
  imports: [RouterLink],
  template: `
    <footer class="bg-deep text-white [&_:focus-visible]:outline-white">
      <div class="wrap grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr] lg:py-16">
        <div class="max-w-sm sm:col-span-2 lg:col-span-1">
          @if (landing(); as brand) {
            <p class="text-2xl font-bold">{{ brand.name }}</p>
            @if (brand.tagline) {
              <p class="mt-2">{{ brand.tagline }}</p>
            }
            <a routerLink="/" class="footer-link mt-2">Parte de {{ site.name() }}</a>
          } @else {
            @if (site.logoHasName()) {
              <img
                src="brand/logo-horizontal-blanco.svg"
                [alt]="site.name()"
                width="202"
                height="56"
                loading="lazy"
              />
            } @else {
              <p class="text-2xl font-bold">{{ site.name() }}</p>
            }
            @if (settings().about; as about) {
              <p class="mt-4 line-clamp-4">{{ about }}</p>
            }
          }
        </div>

        <nav aria-labelledby="pie-tienda">
          <h2 id="pie-tienda" class="font-semibold">Tienda</h2>
          <ul class="mt-2">
            <li><a routerLink="/productos" class="footer-link">Productos</a></li>
            @if (settings().bundles) {
              <li><a routerLink="/combos" class="footer-link">Combos</a></li>
            }
            <li><a [routerLink]="site.brandsPath()" class="footer-link">Marcas</a></li>
            <li><a routerLink="/como-comprar" class="footer-link">Cómo comprar</a></li>
            <li><a routerLink="/mi-cuenta" class="footer-link">Mi cuenta</a></li>
          </ul>
        </nav>

        <nav aria-labelledby="pie-contacto">
          <h2 id="pie-contacto" class="font-semibold">Contacto</h2>
          <ul class="mt-2">
            @if (settings().whatsapp; as number) {
              <li>
                <a [href]="whatsappUrl(number)" rel="noopener" class="footer-link"
                  >WhatsApp {{ formatWhatsapp(number) }}</a
                >
              </li>
            }
            @for (link of social(); track link.label) {
              <li>
                <a [href]="link.url" rel="noopener" class="footer-link">{{ link.label }}</a>
              </li>
            }
            <li><a routerLink="/contacto" class="footer-link">Cómo comunicarte</a></li>
          </ul>
        </nav>

        @if (settings().pages.length) {
          <nav aria-labelledby="pie-legal">
            <h2 id="pie-legal" class="font-semibold">Información legal</h2>
            <ul class="mt-2">
              @for (page of settings().pages; track page.slug) {
                <li>
                  <a [routerLink]="['/legal', page.slug]" class="footer-link">{{ page.title }}</a>
                </li>
              }
            </ul>
          </nav>
        }
      </div>
    </footer>
  `,
})
export class StoreFooter {
  protected readonly site = inject(Site);
  private readonly context = inject(BrandContext);
  protected readonly settings = this.site.settings;
  protected readonly landing = computed(() =>
    this.context.landing() ? this.context.brand() : null,
  );
  protected readonly social = computed(() => socialLinks(this.settings()));
  protected readonly whatsappUrl = whatsappUrl;
  protected readonly formatWhatsapp = formatWhatsapp;
}

export function socialLinks(settings: ReturnType<Site['settings']>) {
  return [
    { label: 'Facebook', url: settings.facebookUrl },
    { label: 'Instagram', url: settings.instagramUrl },
    { label: 'TikTok', url: settings.tiktokUrl },
  ].filter((link) => link.url);
}
