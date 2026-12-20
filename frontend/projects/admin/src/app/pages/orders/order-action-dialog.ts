import { Component, OnInit, computed, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Modal, Submission, TextArea, TextField, formatBs, requiredText } from 'shared';
import { Order, OrderApi, PaymentMethod } from '../../core/order-api';
import { AMOUNT_ERROR, AMOUNT_VALIDATORS, toApiPrice } from '../../core/price';
import { ProblemAlert } from '../../layout/problem-alert';

export type OrderAction = 'pay' | 'ship' | 'deliver' | 'refund' | 'expire' | 'cancel';
type Field = 'method' | 'amount' | 'bankReference' | 'note' | 'reason';

interface Step {
  path: string;
  title: string;
  text: string;
  button: string;
  done: string;
  danger?: boolean;
  fields: Field[];
  noteLabel?: string;
  methods?: Record<PaymentMethod, string>;
}

const STEPS: Record<OrderAction, Step> = {
  pay: {
    path: 'payments/verify',
    title: 'Registrar pago',
    text: 'Hazlo cuando el dinero ya esté en tu cuenta o en tus manos. Debe ser el total exacto del pedido.',
    button: 'Registrar pago',
    done: 'Pago registrado.',
    fields: ['method', 'amount', 'bankReference', 'note'],
    methods: { BANK: 'Con QR', CASH: 'En efectivo' },
    noteLabel: 'Nota interna',
  },
  ship: {
    path: 'ship',
    title: 'Registrar envío',
    text: 'El cliente verá que su pedido está en camino.',
    button: 'Registrar envío',
    done: 'Envío registrado.',
    fields: ['note'],
    noteLabel: 'Datos del envío para el cliente',
  },
  deliver: {
    path: 'deliver',
    title: '¿El cliente ya lo recibió?',
    text: 'También vale si lo recogió en persona.',
    button: 'Registrar entrega',
    done: 'Entrega registrada.',
    fields: [],
  },
  refund: {
    path: 'payments/refund',
    title: 'Registrar devolución',
    text: 'Devuelve primero el dinero: aquí solo queda el registro. La devolución es del total.',
    button: 'Registrar devolución',
    done: 'Devolución registrada.',
    danger: true,
    fields: ['method', 'amount', 'bankReference', 'reason'],
    methods: { BANK: 'Por transferencia', CASH: 'En efectivo' },
  },
  expire: {
    path: 'expire',
    title: '¿Marcar este pedido como vencido?',
    text: 'Antes revisa que el pago no haya llegado al banco y que no hayas acordado cobrarlo en efectivo. No se puede deshacer.',
    button: 'Marcar como vencido',
    done: 'Pedido vencido.',
    danger: true,
    fields: [],
  },
  cancel: {
    path: 'cancel',
    title: '¿Cancelar este pedido?',
    text: 'El cliente verá que se canceló, sin el motivo. No se puede deshacer.',
    button: 'Cancelar pedido',
    done: 'Pedido cancelado.',
    danger: true,
    fields: ['reason'],
  },
};

@Component({
  selector: 'spa-order-action-dialog',
  imports: [Modal, ProblemAlert, ReactiveFormsModule, TextArea, TextField],
  template: `
    <sps-modal [heading]="step().title" (dismissed)="closed.emit()">
      <p>{{ step().text }}</p>
      <form [formGroup]="form" (ngSubmit)="save($event)" novalidate class="space-y-4">
        @for (field of step().fields; track field) {
          @switch (field) {
            @case ('method') {
              <fieldset>
                <legend class="field-label">
                  {{ action() === 'refund' ? '¿Cómo lo devolviste?' : '¿Cómo pagó?' }}
                </legend>
                <div class="flex flex-wrap gap-x-6">
                  @for (method of methods; track method) {
                    <label class="flex min-h-11 items-center gap-2">
                      <input
                        type="radio"
                        class="size-5 shrink-0 accent-primary"
                        formControlName="method"
                        [value]="method"
                        [attr.aria-describedby]="methodMissing() ? 'medio-error' : null"
                      />
                      {{ step().methods![method] }}
                    </label>
                  }
                </div>
                @if (methodMissing()) {
                  <p id="medio-error" class="field-error">Elige una opción.</p>
                }
              </fieldset>
            }
            @case ('amount') {
              <sps-text-field
                label="Monto en Bs"
                [hint]="'Total del pedido: ' + bs(data().order.total!)"
                [patternError]="amountError"
                [control]="form.controls.amount"
              />
            }
            @case ('bankReference') {
              @if (form.controls.method.value === 'BANK') {
                <sps-text-field
                  label="Número de operación del banco"
                  [optional]="true"
                  [control]="form.controls.bankReference"
                />
              }
            }
            @case ('note') {
              <sps-text-area
                [label]="step().noteLabel!"
                [optional]="true"
                [rows]="2"
                [control]="form.controls.note"
              />
            }
            @case ('reason') {
              <sps-text-area
                label="Motivo"
                hint="Queda en el historial del panel."
                [rows]="2"
                [control]="form.controls.reason"
              />
            }
          }
        }
        <spa-problem-alert
          class="block empty:hidden"
          [problem]="saving.problem()"
          (reload)="reload.emit()"
        />
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="btn btn-secondary" (click)="closed.emit()">Volver</button>
          <button
            class="btn"
            [class]="step().danger ? 'btn-danger' : 'btn-primary'"
            [disabled]="saving.pending()"
          >
            {{ step().button }}
          </button>
        </div>
      </form>
    </sps-modal>
  `,
})
export class OrderActionDialog implements OnInit {
  readonly data = input.required<Order>();
  readonly action = input.required<OrderAction>();
  readonly done = output<{ order: Order; notice: string }>();
  readonly closed = output<void>();
  readonly reload = output<void>();
  private readonly api = inject(OrderApi);
  protected readonly bs = formatBs;
  protected readonly amountError = AMOUNT_ERROR;
  protected readonly saving = new Submission();
  protected readonly methods: PaymentMethod[] = ['BANK', 'CASH'];
  protected readonly step = computed(() => STEPS[this.action()]);
  protected readonly form = inject(NonNullableFormBuilder).group({
    method: ['' as PaymentMethod | '', Validators.required],
    amount: ['', AMOUNT_VALIDATORS],
    bankReference: ['', Validators.maxLength(80)],
    note: ['', Validators.maxLength(300)],
    reason: ['', [requiredText, Validators.maxLength(300)]],
  });

  protected methodMissing(): boolean {
    const { method } = this.form.controls;
    return method.invalid && method.touched;
  }

  /** Solo cuentan los campos de este paso. */
  ngOnInit(): void {
    for (const [name, control] of Object.entries(this.form.controls)) {
      if (!this.step().fields.includes(name as Field)) {
        control.disable();
      }
    }
  }

  protected async save(event: Event): Promise<void> {
    await this.saving.submit(event, this.form, async () => {
      const { path, done: notice } = this.step();
      const values: Record<string, string> = { ...this.form.value };
      // El efectivo no tiene número de operación, aunque se haya escrito antes de cambiar de opción.
      if (values['method'] === 'CASH') {
        delete values['bankReference'];
      }
      if (values['amount']) {
        values['amount'] = toApiPrice(values['amount']);
      }
      this.done.emit({ order: await this.api.act(this.data(), path, values), notice });
    });
  }
}
