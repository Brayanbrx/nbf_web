import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Modal, PHONE_PATTERN, Submission, TextField, requiredText, toProblem } from 'shared';
import { Account, Address, CUSTOMER } from '../account';

/** Agenda de direcciones. Guardarlas es opcional: nunca se exige para comprar. */
@Component({
  selector: 'sp-addresses-section',
  host: { class: 'block' },
  imports: [ReactiveFormsModule, TextField, Modal],
  template: `
    <section aria-labelledby="direcciones" class="border-t border-ink/10 pt-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 id="direcciones" class="text-xl font-semibold">Direcciones</h2>
        @if (editing() === null && list().length) {
          <button type="button" class="btn btn-secondary" (click)="edit('new')">
            Añadir dirección
          </button>
        }
      </div>
      <p role="status" class="text-sm text-success">{{ notice() }}</p>

      @if (loadError(); as problem) {
        <div class="alert alert-error mt-4" role="alert">
          <p>{{ problem.detail }}</p>
          <button type="button" class="btn-link" (click)="addresses.reload()">Reintentar</button>
        </div>
      } @else if (!addresses.hasValue()) {
        <p role="status" class="mt-4 text-ink-muted">Cargando direcciones…</p>
      } @else if (editing() === null) {
        @if (list().length) {
          <ul class="mt-4 space-y-3">
            @for (address of list(); track address.id) {
              <li class="card p-4">
                <p class="font-medium">
                  {{ address.label }}
                  @if (address.isDefault) {
                    <span
                      class="ml-2 rounded-full bg-secondary-soft px-2.5 py-0.5 text-sm text-success"
                      >Predeterminada</span
                    >
                  }
                </p>
                <p class="mt-1">{{ address.recipient }}</p>
                <p class="text-ink-muted">{{ address.addressLine }}, {{ address.city }}</p>
                @if (address.reference) {
                  <p class="text-ink-muted">Referencia: {{ address.reference }}</p>
                }
                @if (address.phone) {
                  <p class="text-ink-muted">Teléfono: {{ address.phone }}</p>
                }
                <div class="mt-1 flex gap-6">
                  <button type="button" class="btn-link" (click)="edit(address)">
                    Editar <span class="sr-only">&nbsp;{{ address.label }}</span>
                  </button>
                  <button type="button" class="btn-link" (click)="removing.set(address)">
                    Eliminar <span class="sr-only">&nbsp;{{ address.label }}</span>
                  </button>
                </div>
              </li>
            }
          </ul>
        } @else {
          <p class="mt-3 text-ink-muted">
            Guarda una dirección para no volver a escribirla en tus próximos pedidos.
          </p>
          <button type="button" class="btn btn-secondary mt-4" (click)="edit('new')">
            Añadir dirección
          </button>
        }
      }

      @if (editing() !== null) {
        <form
          [formGroup]="form"
          (ngSubmit)="save($event)"
          novalidate
          class="mt-4 max-w-md space-y-4"
        >
          <h3 class="font-semibold">
            {{ editing() === 'new' ? 'Nueva dirección' : 'Editar dirección' }}
          </h3>
          <sps-text-field
            label="Nombre de la dirección"
            hint="Por ejemplo, Casa u Oficina."
            [control]="form.controls.label"
          />
          <sps-text-field
            label="Quién recibe"
            autocomplete="name"
            [control]="form.controls.recipient"
          />
          <sps-text-field
            label="Ciudad"
            autocomplete="address-level2"
            [control]="form.controls.city"
          />
          <sps-text-field
            label="Zona, calle y número"
            autocomplete="street-address"
            [control]="form.controls.addressLine"
          />
          <sps-text-field
            label="Referencia"
            [optional]="true"
            [control]="form.controls.reference"
          />
          <sps-text-field
            label="Teléfono de contacto"
            type="tel"
            autocomplete="tel"
            [optional]="true"
            patternError="Escribe un teléfono válido, solo números."
            [control]="form.controls.phone"
          />
          <label class="flex min-h-11 items-center gap-3">
            <input type="checkbox" class="size-5 accent-primary" formControlName="isDefault" />
            Usar como predeterminada
          </label>
          @if (submission.problem(); as problem) {
            <p class="alert alert-error" role="alert">{{ problem.detail }}</p>
          }
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-primary" [disabled]="submission.pending()">
              Guardar dirección
            </button>
            <button type="button" class="btn btn-secondary" (click)="editing.set(null)">
              Cancelar
            </button>
          </div>
        </form>
      }

      @if (removing(); as address) {
        <sps-modal heading="¿Eliminar esta dirección?" (dismissed)="removing.set(null)">
          <p>Se eliminará «{{ address.label }}» de tu cuenta.</p>
          @if (submission.problem(); as problem) {
            <p class="alert alert-error" role="alert">{{ problem.detail }}</p>
          }
          <div class="flex flex-wrap justify-end gap-2">
            <button type="button" class="btn btn-secondary" (click)="removing.set(null)">
              Cancelar
            </button>
            <button
              type="button"
              class="btn btn-danger"
              [disabled]="submission.pending()"
              (click)="remove(address)"
            >
              Eliminar dirección
            </button>
          </div>
        </sps-modal>
      }
    </section>
  `,
})
export class AddressesSection {
  private readonly account = inject(Account);
  protected readonly addresses = httpResource<Address[]>(() => `${CUSTOMER}/addresses`);
  protected readonly list = computed(() =>
    this.addresses.hasValue() ? (this.addresses.value() ?? []) : [],
  );
  protected readonly loadError = computed(() => {
    const error = this.addresses.error();
    return error ? toProblem(error) : null;
  });
  protected readonly editing = signal<Address | 'new' | null>(null);
  protected readonly removing = signal<Address | null>(null);
  protected readonly notice = signal('');
  protected readonly submission = new Submission();
  protected readonly form = inject(NonNullableFormBuilder).group({
    label: ['', [requiredText, Validators.maxLength(40)]],
    recipient: ['', [requiredText, Validators.maxLength(120)]],
    city: ['', [requiredText, Validators.maxLength(80)]],
    addressLine: ['', [requiredText, Validators.maxLength(250)]],
    reference: ['', Validators.maxLength(250)],
    phone: ['', Validators.pattern(PHONE_PATTERN)],
    isDefault: [false],
  });

  protected edit(address: Address | 'new'): void {
    const profile = this.account.profile();
    this.notice.set('');
    this.submission.clear();
    this.form.reset(
      address === 'new'
        ? { recipient: profile?.name ?? '', phone: profile?.phone ?? '' }
        : { ...address, reference: address.reference ?? '', phone: address.phone ?? '' },
    );
    this.editing.set(address);
  }

  protected async save(event: Event): Promise<void> {
    const editing = this.editing();
    const value = this.form.getRawValue();
    const body = { ...value, phone: value.phone.trim() };
    const saved = await this.submission.submit(event, this.form, () =>
      editing === 'new' || !editing
        ? this.account.addAddress(body)
        : this.account.updateAddress(editing.id, body),
    );
    if (saved) {
      this.finish('Dirección guardada.');
    }
  }

  protected async remove(address: Address): Promise<void> {
    if (await this.submission.run(() => this.account.deleteAddress(address.id))) {
      this.finish('Dirección eliminada.');
    }
  }

  private finish(notice: string): void {
    this.editing.set(null);
    this.removing.set(null);
    this.notice.set(notice);
    this.addresses.reload();
  }
}
