import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HomeTheme } from 'shared';
import { PageSection } from './catalog-api';
import { ADMIN } from './api';

export interface SettingsValues {
  siteName: string;
  whatsapp: string;
  email: string;
  city: string;
  address: string;
  openingHours: string;
  about: string;
  facebookUrl: string;
  instagramUrl: string;
  tiktokUrl: string;
}

export type SiteSettings = { [Key in keyof SettingsValues]: string | null } & { version: number };

/** Un paso de la compra o una pregunta con su respuesta. */
export interface TextItem {
  title: string;
  text: string;
}

export interface TextsValues {
  heroTitle: string;
  heroText: string;
  buyIntro: string;
  steps: TextItem[];
  questions: TextItem[];
}

export type StoreTexts = TextsValues & { version: number };

export interface HomeView {
  theme: HomeTheme | null;
  sections: PageSection[];
  heroTitle: string;
  heroText: string;
  version: number;
}

export interface ContentPage {
  slug: string;
  title: string;
  body: string;
  published: boolean;
  updatedAt: string;
  version: number;
}

@Injectable({ providedIn: 'root' })
export class ContentApi {
  private readonly http = inject(HttpClient);

  updateHome(theme: HomeTheme, sections: object[], version: number) {
    return firstValueFrom(
      this.http.put<HomeView>(`${ADMIN}/settings/home`, { theme, sections, version }),
    );
  }

  updateSettings(values: SettingsValues, version: number) {
    return firstValueFrom(this.http.put<SiteSettings>(`${ADMIN}/settings`, { ...values, version }));
  }

  updateTexts(values: TextsValues, version: number) {
    return firstValueFrom(
      this.http.put<StoreTexts>(`${ADMIN}/settings/texts`, { ...values, version }),
    );
  }

  updatePage(page: ContentPage, values: Pick<ContentPage, 'title' | 'body' | 'published'>) {
    return firstValueFrom(
      this.http.put<ContentPage>(`${ADMIN}/pages/${page.slug}`, {
        ...values,
        version: page.version,
      }),
    );
  }
}
