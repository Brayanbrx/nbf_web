import { httpResource } from '@angular/common/http';
import { Component, effect, inject, signal } from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Submission, TextArea, TextField, requiredText } from 'shared';
import { ORDER_SETTINGS, OrderApi, OrderRules, OrderSettings } from '../../core/order-api';
import { whole } from '../../core/catalog-forms';
import { EditsData } from '../../core/pending-changes';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { ProblemAlert } from '../../layout/problem-alert';
import { QrSettings } from './qr-settings';

const HOURS = { min: 1, max: 720 };

/** Plazos, límites y datos obligatorios de los pedidos, pago en efectivo y QR de cobro. */
@Component({
  selector: 'spa-order-settings-page',
  imports: [LoadState, ProblemAlert, QrSettings, ReactiveFormsModule, TextArea, TextField],
  template: `
    <spa-load-state [resource]="settings" />
    @if (settings.hasValue()) {
      <div class="grid max-w-5xl items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <form [formGroup]="form" (ngSubmit)="save($event)" novalidate class="card">
          <p class="text-ink-muted">
            Valen para lo que ocurra desde que guardes. Los plazos que ya corren no cambian.
          </p>
          @for (group of groups; track group.legend) {
            <fieldset class="mt-6 min-w-0 space-y-4" [disabled]="!canEdit">
              <legend class="text-lg font-semibold">{{ group.legend }}</legend>
              @for (field of group.fields; track field.control) {
                <sps-text-field
                  class="max-w-md"
                  [label]="field.label"
                  [hint]="field.hint"
                  [patternError]="rangeError(field.control)"
                  [control]="form.controls[field.control]"
                />
              }
            </fieldset>
          }
          <fieldset class="mt-6 min-w-0" [disabled]="!canEdit">
            <legend class="text-lg font-semibold">Datos obligatorios</legend>
            <p class="field-hint">
              La ciudad siempre se pide, porque de ella depende el envío. Cada dato obligatorio hace
              que algunas personas dejen el pedido a medias.
            </p>
            <label class="mt-2 flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                class="size-5 shrink-0 accent-primary"
                formControlName="nameRequired"
              />
              Nombre
            </label>
            <label class="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                class="size-5 shrink-0 accent-primary"
                formControlName="phoneRequired"
              />
              Teléfono
            </label>
          </fieldset>
          <fieldset class="mt-6 min-w-0" [disabled]="!canEdit">
            <legend class="text-lg font-semibold">Pago en efectivo</legend>
            <p class="field-hint">
              El cliente lo ve junto al QR después de aceptar el total, y te escribe por WhatsApp
              para acordar la entrega del dinero.
            </p>
            <label class="mt-2 flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                class="size-5 shrink-0 accent-primary"
                formControlName="cashEnabled"
              />
              Aceptar efectivo
            </label>
            @if (form.controls.cashEnabled.value) {
              <sps-text-area
                class="mt-2 max-w-md"
                label="Condiciones para el cliente"
                hint="Por ejemplo: en qué ciudades, dónde o en qué horario."
                [optional]="true"
                [rows]="2"
                [control]="form.controls.cashNote"
              />
            }
          </fieldset>
          <spa-problem-alert
            class="mt-4 block empty:hidden"
            [problem]="saving.problem()"
            (reload)="reload()"
          />
          <p role="status" [class]="notice() ? 'alert alert-success mt-4' : ''">{{ notice() }}</p>
          @if (canEdit) {
            <button class="btn btn-primary mt-6" [disabled]="saving.pending()">
              Guardar reglas
            </button>
          }
        </form>
        <spa-qr-settings
          [settings]="settings.value()!"
          (changed)="settings.set($event)"
          (reload)="settings.reload()"
        />
      </div>
    }
  `,
})
export class OrderSettingsPage implements EditsData {
  protected readonly canEdit = inject(Session).has('settings.update');
  protected readonly settings = httpResource<OrderSettings>(() => ORDER_SETTINGS);
  protected readonly notice = signal('');
  protected readonly saving = new Submission();
  private readonly api = inject(OrderApi);
  private readonly ranges = {
    requestHours: HOURS,
    quoteHours: HOURS,
    paymentHours: HOURS,
    accessDays: { min: 1, max: 90 },
    maxQuantity: { min: 1, max: 999 },
    maxProducts: { min: 1, max: 100 },
  };
  protected readonly groups = [
    {
      legend: 'Plazos',
      fields: [
        {
          control: 'requestHours',
          label: 'Horas para confirmar un pedido nuevo',
          hint: 'Si no lo atiendes a tiempo, vence solo.',
        },
        {
          control: 'quoteHours',
          label: 'Horas para que el cliente acepte el total',
          hint: 'Después, la cotización vence y tendrías que enviar otra.',
        },
        {
          control: 'paymentHours',
          label: 'Horas para pagar después de aceptar',
          hint: 'Al terminar, el cliente deja de ver cómo pagar. El pedido no se cancela solo: lo decides tú.',
        },
        {
          control: 'accessDays',
          label: 'Días que sirve el enlace privado',
          hint: 'Se alarga cada vez que avanzas el pedido.',
        },
      ],
    },
    {
      legend: 'Límites de un pedido',
      fields: [
        { control: 'maxQuantity', label: 'Unidades de un mismo producto', hint: '' },
        { control: 'maxProducts', label: 'Productos distintos', hint: '' },
      ],
    },
  ] as const;
  protected readonly form = inject(NonNullableFormBuilder).group({
    requestHours: this.number('requestHours'),
    quoteHours: this.number('quoteHours'),
    paymentHours: this.number('paymentHours'),
    accessDays: this.number('accessDays'),
    maxQuantity: this.number('maxQuantity'),
    maxProducts: this.number('maxProducts'),
    nameRequired: [false],
    phoneRequired: [false],
    cashEnabled: [false],
    cashNote: ['', Validators.maxLength(300)],
  });

  constructor() {
    effect(() => {
      const settings = this.settings.hasValue() ? this.settings.value() : undefined;
      if (settings && !this.form.dirty) {
        const { nameRequired, phoneRequired, cashEnabled, cashNote, ...numbers } = settings.values;
        const texts = Object.entries(numbers).map(([key, value]) => [key, String(value)]);
        this.form.reset({
          ...Object.fromEntries(texts),
          nameRequired,
          phoneRequired,
          cashEnabled,
          cashNote: cashNote ?? '',
        });
      }
    });
  }

  hasChanges(): boolean {
    return this.form.dirty;
  }

  protected rangeError(control: keyof typeof this.ranges): string {
    const { min, max } = this.ranges[control];
    return `Escribe un número entero entre ${min} y ${max}.`;
  }

  protected async save(event: Event): Promise<void> {
    this.notice.set('');
    await this.saving.submit(event, this.form, async () => {
      const { nameRequired, phoneRequired, cashEnabled, cashNote, ...texts } =
        this.form.getRawValue();
      const numbers = Object.entries(texts).map(([key, value]) => [key, Number(value)]);
      const rules: OrderRules = {
        ...Object.fromEntries(numbers),
        nameRequired,
        phoneRequired,
        cashEnabled,
        cashNote: cashNote.trim() || null,
      };
      const saved = await this.api.updateRules(rules, this.settings.value()!.version);
      this.form.markAsPristine();
      this.settings.set(saved);
      this.notice.set('Reglas guardadas.');
    });
  }

  protected reload(): void {
    this.saving.clear();
    this.form.markAsPristine();
    this.settings.reload();
  }

  private number(control: keyof typeof this.ranges): [string, ValidatorFn[]] {
    const { min, max } = this.ranges[control];
    return ['', [requiredText, whole(min, max)]];
  }
}
