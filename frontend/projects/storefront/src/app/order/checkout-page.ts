import { httpResource } from '@angular/common/http';
import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { PHONE_PATTERN, Submission, TextArea, TextField, formatBs, requiredText } from 'shared';
import { Account, Address, CUSTOMER } from '../account/account';
import { AvailabilityLabel } from '../catalog/availability-label';
import { Site } from '../core/site';
import { SITE_ORIGIN } from '../core/site-origin';
import { BundleParts } from './bundle-parts';
import { Cart, bundleId, referenceOf } from './cart';
import { inquiryItems, keepCartUpToDate } from './cart-page';
import { OrderApi, quoteOf } from './order-api';
import { OrderFailure, isUnavailable } from './order-failure';

/**
 * Envío del pedido. Se puede enviar como invitado sin ningún paso previo; con la sesión abierta, también con la
 * cuenta. «Comprar ahora» llega con el producto o el combo en la dirección y no toca el carrito.
 */
@Component({
  selector: 'sp-checkout-page',
  imports: [
    AvailabilityLabel,
    BundleParts,
    OrderFailure,
    ReactiveFormsModule,
    RouterLink,
    TextArea,
    TextField,
  ],
  template: `
    <div class="wrap py-8 sm:py-12">
      <h1 class="text-headline font-bold text-primary">Enviar pedido</h1>
      @if (!direct() && !cart.ready()) {
        <p role="status" class="mt-6 text-ink-muted">Cargando tu pedido…</p>
      } @else if (!items().length) {
        <p class="mt-6 text-lg text-ink-muted">No hay productos para enviar.</p>
        <a routerLink="/productos" class="btn btn-primary mt-6">Ver productos</a>
      } @else {
        <form
          #orderForm
          [formGroup]="form"
          (ngSubmit)="submit($event)"
          novalidate
          class="mt-6 grid items-start gap-10 lg:grid-cols-[1fr_24rem]"
        >
          <div class="max-w-xl space-y-8">
            @if (account.profile(); as profile) {
              <fieldset>
                <legend class="text-xl font-bold">¿Cómo quieres pedir?</legend>
                <div class="mt-3 space-y-2">
                  <label class="flex min-h-11 items-center gap-3">
                    <input
                      type="radio"
                      name="modalidad"
                      class="size-5 shrink-0 accent-primary"
                      [checked]="mode() === 'ACCOUNT'"
                      (change)="mode.set('ACCOUNT')"
                    />
                    <span class="min-w-0"
                      >Con mi cuenta
                      <span class="text-ink-muted [overflow-wrap:anywhere]"
                        >({{ profile.email }})</span
                      ></span
                    >
                  </label>
                  <label class="flex min-h-11 items-center gap-3">
                    <input
                      type="radio"
                      name="modalidad"
                      class="size-5 shrink-0 accent-primary"
                      [checked]="mode() === 'GUEST'"
                      (change)="mode.set('GUEST')"
                    />
                    Como invitado
                  </label>
                </div>
                @if (mode() === 'GUEST') {
                  <p class="field-hint">Este pedido no aparecerá en tu cuenta.</p>
                }
              </fieldset>
            } @else {
              <div class="rounded-brand bg-primary-soft px-5 py-4">
                <p class="font-semibold">Pides como invitado: no necesitas una cuenta.</p>
                <p class="mt-1">
                  Si prefieres guardar este pedido en la tuya,
                  <a
                    routerLink="/iniciar-sesion"
                    [queryParams]="{ volver: router.url }"
                    class="link"
                    >inicia sesión</a
                  >
                  o <a routerLink="/registro" class="link">crea una</a>. Tu carrito no se pierde.
                </p>
              </div>
            }

            <div class="space-y-4">
              <h2 class="text-xl font-bold">Entrega y contacto</h2>
              @if (savedAddresses().length) {
                <div>
                  <label for="direccion" class="field-label">Dirección de entrega</label>
                  <select id="direccion" class="input" formControlName="addressId">
                    <option value="">La coordino por WhatsApp</option>
                    @for (address of savedAddresses(); track address.id) {
                      <option [value]="address.id">
                        {{ address.label }}: {{ address.addressLine }}, {{ address.city }}
                      </option>
                    }
                  </select>
                </div>
              }
              @if (!usesAddress()) {
                <sps-text-field
                  label="Ciudad"
                  hint="De ella depende el costo del envío."
                  autocomplete="address-level2"
                  [control]="form.controls.city"
                />
              }
              <sps-text-field
                label="Nombre"
                autocomplete="name"
                [optional]="!rules.nameRequired"
                [control]="form.controls.contactName"
              />
              <sps-text-field
                label="Teléfono"
                type="tel"
                autocomplete="tel"
                patternError="Escribe un teléfono válido, solo números."
                [optional]="!rules.phoneRequired"
                [control]="form.controls.contactPhone"
              />
              <sps-text-area
                label="Nota para el vendedor"
                [optional]="true"
                [rows]="3"
                [control]="form.controls.note"
              />
            </div>
          </div>

          <section
            class="rounded-brand bg-primary-soft p-6 lg:sticky lg:top-6"
            aria-labelledby="pedido"
          >
            <h2 id="pedido" class="text-xl font-bold">Tu pedido</h2>
            @if (quote.value(); as current) {
              <ul class="mt-4 space-y-3">
                @for (line of current.lines; track line.product) {
                  <li class="flex justify-between gap-4">
                    <div class="min-w-0">
                      <p class="break-words">{{ line.quantity }} × {{ line.name }}</p>
                      @if (line.brand; as brand) {
                        <p class="text-sm text-ink-muted">{{ brand.name }}</p>
                      }
                      <sp-bundle-parts [parts]="line.components" [bundles]="line.quantity" />
                      @if (line.availability !== 'AVAILABLE') {
                        <sp-availability [value]="line.availability" />
                      }
                    </div>
                    <p class="shrink-0 font-medium">{{ bs(line.lineTotal) }}</p>
                  </li>
                }
              </ul>
              <dl class="mt-5 space-y-2 border-t border-ink/15 pt-4">
                <div class="flex justify-between gap-4">
                  <dt>Subtotal</dt>
                  <dd class="text-xl font-bold" data-testid="subtotal">
                    {{ bs(current.subtotal) }}
                  </dd>
                </div>
                <div class="flex justify-between gap-4">
                  <dt>Envío</dt>
                  <dd class="text-right text-ink-muted">Lo acordamos por WhatsApp</dd>
                </div>
              </dl>
            } @else if (!quote.problem()) {
              <p role="status" class="mt-4 text-ink-muted">Consultando precios…</p>
            }

            <div #feedback tabindex="-1" class="mt-5 space-y-3 outline-none empty:hidden">
              @if (quote.problem(); as problem) {
                <sp-order-failure
                  heading="No pudimos consultar los precios"
                  [problem]="problem"
                  [items]="inquiry()"
                  (retry)="quote.reload()"
                />
              } @else if (submission.problem(); as problem) {
                @if (failed()) {
                  <sp-order-failure
                    heading="No pudimos registrar tu pedido"
                    [problem]="problem"
                    [items]="inquiry()"
                    (retry)="orderForm.requestSubmit()"
                  />
                } @else {
                  <div class="alert alert-error text-base" role="alert">
                    <p class="font-semibold">{{ problem.detail }}</p>
                    @if (problem.fieldErrors.length) {
                      <ul class="mt-2 list-disc space-y-1 pl-5">
                        @for (change of problem.fieldErrors; track $index) {
                          <li>{{ change.message }}</li>
                        }
                      </ul>
                    }
                  </div>
                }
              }
              @if (otherAccount(); as email) {
                <p class="alert alert-error text-base" role="alert">
                  Ahora está abierta la cuenta {{ email }}. Revisa los datos y vuelve a enviar.
                </p>
              }
            </div>

            @if (blocked()) {
              <p class="mt-5">
                @if (direct()) {
                  {{ combo() ? 'Este combo' : 'Este producto' }} no se puede pedir ahora.
                  <a routerLink="/productos" class="link">Ver otros productos</a>
                } @else {
                  Quita lo agotado para continuar.
                  <a routerLink="/carrito" class="link">Ir al carrito</a>
                }
              </p>
            } @else if (!failed()) {
              <button
                class="btn btn-primary mt-5 w-full"
                [disabled]="submission.pending() || quote.loading() || !quote.value()"
              >
                {{
                  submission.pending()
                    ? 'Enviando…'
                    : mode() === 'GUEST'
                      ? 'Enviar pedido como invitado'
                      : 'Enviar pedido'
                }}
              </button>
              <p class="mt-3 text-sm">
                Es una solicitud, sin pago. Primero confirmamos existencias, envío y total.
              </p>
            }
          </section>
        </form>
      }
    </div>
  `,
})
export class CheckoutPage {
  /** «Comprar ahora»: producto o combo, y cantidad, vienen en la dirección. */
  readonly producto = input<string>();
  readonly combo = input<string>();
  readonly cantidad = input<string>();

  protected readonly cart = inject(Cart);
  protected readonly account = inject(Account);
  protected readonly router = inject(Router);
  private readonly api = inject(OrderApi);
  private readonly origin = inject(SITE_ORIGIN);
  protected readonly bs = formatBs;
  protected readonly rules = inject(Site).settings().orders;

  private readonly directId = computed(() => {
    const bundle = this.combo();
    return bundle ? bundleId(bundle) : this.producto();
  });
  protected readonly direct = computed(() => !!this.directId());
  protected readonly items = computed(() => {
    const id = this.directId();
    return id ? [{ id, quantity: this.cart.clamp(Number(this.cantidad())) }] : this.cart.items();
  });
  protected readonly quote = quoteOf(this.items);
  protected readonly blocked = computed(() => {
    const quote = this.quote.value();
    return (
      !!quote &&
      (!quote.lines.length || quote.lines.some((line) => line.availability === 'OUT_OF_STOCK'))
    );
  });
  protected readonly inquiry = computed(() =>
    inquiryItems(this.items(), this.quote.value(), this.origin),
  );

  /** Quien abrió su cuenta suele querer usarla; sin ella, siempre como invitado. */
  protected readonly mode = linkedSignal<'GUEST' | 'ACCOUNT'>(() =>
    this.account.profile() ? 'ACCOUNT' : 'GUEST',
  );
  private readonly addresses = httpResource<Address[]>(() =>
    this.account.profile() ? `${CUSTOMER}/addresses` : undefined,
  );
  protected readonly savedAddresses = computed(() =>
    this.mode() === 'ACCOUNT' && this.addresses.hasValue() ? (this.addresses.value() ?? []) : [],
  );
  protected readonly form = inject(NonNullableFormBuilder).group({
    addressId: [''],
    city: ['', [requiredText, Validators.maxLength(80)]],
    contactName: [
      '',
      [Validators.maxLength(120), ...(this.rules.nameRequired ? [requiredText] : [])],
    ],
    contactPhone: [
      '',
      [Validators.pattern(PHONE_PATTERN), ...(this.rules.phoneRequired ? [requiredText] : [])],
    ],
    note: ['', Validators.maxLength(500)],
  });
  private readonly addressId = toSignal(this.form.controls.addressId.valueChanges, {
    initialValue: '',
  });
  protected readonly usesAddress = computed(() =>
    this.savedAddresses().some(({ id }) => id === this.addressId()),
  );
  protected readonly submission = new Submission();
  /** El servidor no respondió: el aviso ya trae el botón para reintentar. */
  protected readonly failed = computed(() => {
    const problem = this.submission.problem();
    return !!problem && isUnavailable(problem);
  });
  protected readonly otherAccount = signal('');
  private token = '';
  private readonly feedback = viewChild<ElementRef<HTMLElement>>('feedback');

  constructor() {
    keepCartUpToDate(this.cart, () => (this.direct() ? null : this.quote.value()));
    // La dirección guardada ya trae su ciudad.
    effect(() => {
      const { city } = this.form.controls;
      if (this.usesAddress()) {
        city.disable();
      } else {
        city.enable();
      }
    });
    void this.prefill();
  }

  /** Si la cuenta no responde, se sigue como invitado: nunca impide comprar. */
  private async prefill(): Promise<void> {
    const profile = await this.account.current().catch(() => null);
    const { contactName, contactPhone } = this.form.controls;
    if (profile && !contactName.value && !contactPhone.value) {
      this.form.patchValue({ contactName: profile.name, contactPhone: profile.phone ?? '' });
    }
  }

  protected async submit(event: Event): Promise<void> {
    await this.submission.submit(event, this.form, () => this.register());
    await this.finish();
  }

  private async register(): Promise<void> {
    const quote = this.quote.value();
    this.otherAccount.set('');
    if (!quote || (this.mode() === 'ACCOUNT' && (await this.identityChanged()))) {
      return;
    }
    const { addressId, city, contactName, contactPhone, note } = this.form.getRawValue();
    const { token } = await this.api.register({
      mode: this.mode(),
      items: quote.lines.map(({ product, quantity, unitPrice }) => ({
        ...referenceOf(product),
        quantity,
        shownPrice: unitPrice,
      })),
      city: this.usesAddress() ? '' : city.trim(),
      contactName: contactName.trim(),
      contactPhone: contactPhone.trim(),
      note: note.trim(),
      addressId: this.usesAddress() ? addressId : null,
    });
    this.token = token;
  }

  private async finish(): Promise<void> {
    if (this.token) {
      if (!this.direct()) {
        this.cart.clear();
      }
      // Sustituye esta página: «Atrás» no debe volver a un formulario ya enviado.
      await this.router.navigate(['/pedido'], { fragment: this.token, replaceUrl: true });
      return;
    }
    const problem = this.submission.problem();
    if (problem) {
      this.recover(problem.code);
    }
    if (problem || this.otherAccount()) {
      setTimeout(() => this.feedback()?.nativeElement.focus());
    }
  }

  /** En otra pestaña pudieron cerrar la sesión o entrar con otra cuenta: el pedido no debe ir a quien no es. */
  private async identityChanged(): Promise<boolean> {
    const shown = this.account.profile()?.email;
    const current = await this.account.refresh();
    if (!current || current.email === shown) {
      return false;
    }
    this.form.controls.addressId.setValue('');
    this.addresses.reload();
    this.otherAccount.set(current.email);
    return true;
  }

  private recover(code: string): void {
    switch (code) {
      case 'ORDER_CHANGED':
        this.quote.reload();
        break;
      case 'UNAUTHENTICATED':
        this.account.clear();
        break;
      case 'IDEMPOTENCY_CONFLICT':
      case 'ALREADY_REGISTERED':
        this.api.forgetAttempt();
        break;
    }
  }
}
