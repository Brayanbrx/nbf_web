import { httpResource } from '@angular/common/http';
import { Component, effect, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Submission, TextArea, TextField, requiredText } from 'shared';
import { ADMIN } from '../../core/api';
import { ContentApi, SettingsValues, SiteSettings } from '../../core/content-api';
import { EditsData } from '../../core/pending-changes';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { ProblemAlert } from '../../layout/problem-alert';

const link = (domain: string) => [
  Validators.maxLength(200),
  Validators.pattern(new RegExp(`^\\s*(https://([a-z-]+\\.)?${domain}\\.com/\\S+)?\\s*$`)),
];

@Component({
  selector: 'spa-settings-page',
  imports: [LoadState, ProblemAlert, ReactiveFormsModule, TextArea, TextField],
  template: `
    <p class="max-w-2xl text-ink-muted">
      Se aplican en toda la tienda al guardar. Lo que dejes vacío no se muestra.
    </p>
    <p role="status" [class]="notice() ? 'alert alert-success mt-4 max-w-2xl' : ''">
      {{ notice() }}
    </p>
    <div class="mt-6"><spa-load-state [resource]="settings" /></div>
    @if (settings.hasValue()) {
      <form [formGroup]="form" (ngSubmit)="save($event)" novalidate class="card max-w-2xl">
        <fieldset class="min-w-0 space-y-4" [disabled]="!canEdit">
          <legend class="text-lg font-semibold">Identidad</legend>
          <sps-text-field
            label="Nombre del sitio"
            hint="Aparece en la tienda, al compartir, en los correos de cuenta y en la hoja de instrucciones de Excel."
            [control]="form.controls.siteName"
          />
          <sps-text-area
            label="Quiénes somos"
            hint="Un párrafo breve. Se ve en «Contacto» y en el pie."
            [optional]="true"
            [rows]="5"
            [control]="form.controls.about"
          />
        </fieldset>
        <fieldset class="mt-8 min-w-0 space-y-4" [disabled]="!canEdit">
          <legend class="text-lg font-semibold">Contacto</legend>
          <sps-text-field
            label="WhatsApp de pedidos"
            type="tel"
            hint="Con código de país y solo dígitos. Por ejemplo, 59170000000."
            patternError="Escribe el código de país y el número, solo dígitos. Por ejemplo, 59170000000."
            [optional]="true"
            [control]="form.controls.whatsapp"
          />
          <sps-text-field
            label="Correo"
            type="email"
            [optional]="true"
            [control]="form.controls.email"
          />
          <sps-text-field label="Ciudad" [optional]="true" [control]="form.controls.city" />
          <sps-text-field label="Dirección" [optional]="true" [control]="form.controls.address" />
          <sps-text-area
            label="Horario"
            hint="Por ejemplo: Lunes a viernes, de 9:00 a 18:30."
            [optional]="true"
            [rows]="3"
            [control]="form.controls.openingHours"
          />
        </fieldset>
        <fieldset class="mt-8 min-w-0 space-y-4" [disabled]="!canEdit">
          <legend class="text-lg font-semibold">Redes sociales</legend>
          @for (network of networks; track network.label) {
            <sps-text-field
              [label]="network.label"
              [hint]="'Dirección completa: ' + network.example"
              [patternError]="'Pega la dirección completa: ' + network.example"
              [optional]="true"
              [control]="form.controls[network.control]"
            />
          }
        </fieldset>
        <spa-problem-alert
          class="mt-4 block empty:hidden"
          [problem]="saving.problem()"
          (reload)="reload()"
        />
        @if (canEdit) {
          <button class="btn btn-primary mt-6" [disabled]="saving.pending()">
            Guardar ajustes
          </button>
        }
      </form>
    }
  `,
})
export class SettingsPage implements EditsData {
  protected readonly canEdit = inject(Session).has('settings.update');
  protected readonly settings = httpResource<SiteSettings>(() => `${ADMIN}/settings`);
  protected readonly notice = signal('');
  protected readonly saving = new Submission();
  protected readonly networks = [
    {
      label: 'Facebook',
      control: 'facebookUrl',
      example: 'https://www.facebook.com/…',
    },
    {
      label: 'Instagram',
      control: 'instagramUrl',
      example: 'https://www.instagram.com/…',
    },
    { label: 'TikTok', control: 'tiktokUrl', example: 'https://www.tiktok.com/@…' },
  ] as const;
  protected readonly form = inject(NonNullableFormBuilder).group({
    siteName: ['', [requiredText, Validators.maxLength(60)]],
    whatsapp: ['', Validators.pattern(/^\s*([1-9]\d{7,14})?\s*$/)],
    email: ['', [Validators.email, Validators.maxLength(254)]],
    city: ['', Validators.maxLength(80)],
    address: ['', Validators.maxLength(200)],
    openingHours: ['', Validators.maxLength(300)],
    about: ['', Validators.maxLength(2000)],
    facebookUrl: ['', link('facebook')],
    instagramUrl: ['', link('instagram')],
    tiktokUrl: ['', link('tiktok')],
  });
  private readonly api = inject(ContentApi);

  constructor() {
    effect(() => {
      const settings = this.settings.hasValue() ? this.settings.value() : undefined;
      if (settings && !this.form.dirty) {
        const values = Object.keys(this.form.controls).map((key) => [
          key,
          settings[key as keyof SettingsValues] ?? '',
        ]);
        this.form.reset(Object.fromEntries(values));
      }
    });
  }

  hasChanges(): boolean {
    return this.form.dirty;
  }

  protected async save(event: Event): Promise<void> {
    this.notice.set('');
    await this.saving.submit(event, this.form, async () => {
      const values = this.form.getRawValue();
      values.whatsapp = values.whatsapp.trim();
      const saved = await this.api.updateSettings(values, this.settings.value()!.version);
      this.form.markAsPristine();
      this.settings.set(saved);
      this.notice.set('Ajustes guardados. Ya se ven en la tienda.');
    });
  }

  protected reload(): void {
    this.saving.clear();
    this.form.markAsPristine();
    this.settings.reload();
  }
}
