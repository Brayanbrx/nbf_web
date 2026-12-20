import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { pageSeo } from '../../core/seo';
import { Site, formatWhatsapp, whatsappUrl } from '../../core/site';
import { socialLinks } from '../../layout/store-footer';

@Component({
  selector: 'sp-contact-page',
  imports: [RouterLink],
  template: `
    <div class="wrap grid gap-12 py-8 sm:py-12 lg:grid-cols-2">
      <div>
        <h1 class="text-headline font-bold text-primary">Contacto</h1>
        @if (settings().whatsapp; as number) {
          <p class="mt-4 max-w-prose text-lg text-ink-muted">
            Escríbenos por WhatsApp: es la forma más rápida de resolver una duda o seguir tu pedido.
          </p>
          <a
            [href]="whatsappUrl(number)"
            rel="noopener"
            class="btn btn-primary mt-6 text-lg sm:px-7 sm:py-3"
            >Escribir al {{ formatWhatsapp(number) }}</a
          >
        } @else {
          <p class="mt-4 max-w-prose text-lg text-ink-muted">
            Pronto publicaremos aquí nuestro número de WhatsApp. Mientras tanto, puedes ver los
            productos y sus precios.
          </p>
          <a routerLink="/productos" class="btn btn-primary mt-6">Ver productos</a>
        }
        @if (details().length || settings().email) {
          <dl class="mt-10 space-y-6">
            @for (item of details(); track item.label) {
              <div>
                <dt class="font-semibold">{{ item.label }}</dt>
                <dd class="whitespace-pre-line text-ink-muted">{{ item.value }}</dd>
              </div>
            }
            @if (settings().email; as email) {
              <div>
                <dt class="font-semibold">Correo</dt>
                <dd>
                  <a [href]="'mailto:' + email" class="btn-link break-all">{{ email }}</a>
                </dd>
              </div>
            }
          </dl>
        }
        @if (social().length) {
          <h2 class="mt-10 font-semibold">Redes sociales</h2>
          <ul class="flex flex-wrap gap-x-6">
            @for (link of social(); track link.label) {
              <li>
                <a [href]="link.url" rel="noopener" class="btn-link">{{ link.label }}</a>
              </li>
            }
          </ul>
        }
      </div>
      @if (settings().about; as about) {
        <section
          class="self-start rounded-brand bg-primary-soft p-6 sm:p-10"
          aria-labelledby="nosotros"
        >
          <h2 id="nosotros" class="text-title font-bold text-primary">Quiénes somos</h2>
          <p class="mt-4 text-lg whitespace-pre-line">{{ about }}</p>
        </section>
      }
    </div>
  `,
})
export class ContactPage {
  private readonly site = inject(Site);
  protected readonly settings = this.site.settings;
  protected readonly details = computed(() => {
    const { address, city, openingHours } = this.settings();
    return [
      {
        label: 'Dónde estamos',
        value: [address, city && `${city}, Bolivia`].filter(Boolean).join('\n'),
      },
      { label: 'Horario', value: openingHours },
    ].filter((item) => item.value);
  });
  protected readonly social = computed(() => socialLinks(this.settings()));
  protected readonly whatsappUrl = whatsappUrl;
  protected readonly formatWhatsapp = formatWhatsapp;

  constructor() {
    pageSeo(() => ({
      title: 'Contacto',
      description: `Cómo comunicarte con ${this.site.name()}: WhatsApp, horario y ubicación.`,
      path: '/contacto',
    }));
  }
}
