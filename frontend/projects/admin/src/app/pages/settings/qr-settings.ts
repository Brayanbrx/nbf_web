import {
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Modal, Submission, TextField } from 'shared';
import { OrderApi, OrderSettings } from '../../core/order-api';
import { MediaAsset } from '../../core/catalog-api';
import { Session } from '../../core/session';
import { ImageUpload } from '../../layout/image-upload';
import { ProblemAlert } from '../../layout/problem-alert';

/** QR de cobro. Cambiarlo desvía el dinero de los clientes, así que pide la contraseña. */
@Component({
  selector: 'spa-qr-settings',
  imports: [ImageUpload, Modal, ProblemAlert, ReactiveFormsModule, TextField],
  host: { class: 'block' },
  template: `
    <section class="card" aria-labelledby="qr">
      <h2 id="qr" class="text-lg font-semibold">QR de cobro</h2>
      <p class="mt-1 text-ink-muted">
        Lo ve solo el cliente que aceptó su total. Usa el QR de monto libre de tu banco: cada pedido
        tiene un total distinto.
      </p>
      @if (current()) {
        <img
          [src]="current()"
          alt="QR de cobro vigente"
          class="mt-4 aspect-square w-full max-w-64 rounded-brand bg-white object-contain p-3 ring-1 ring-ink/10"
        />
      } @else if (!settings().qrImageId) {
        <p class="alert alert-error mt-4">
          Todavía no hay un QR. Sin él no puedes enviar cotizaciones.
        </p>
      }
      <spa-problem-alert class="mt-4 block empty:hidden" [problem]="loading.problem()" />
      @if (settings().ordersWithOldQr; as references) {
        @if (references.length) {
          <p class="alert mt-4 border-warning/50 bg-warning/5">
            Estos pedidos por cobrar usan un QR anterior: {{ references.join(', ') }}. Si ese QR ya
            no sirve, envíales otra cotización.
          </p>
        }
      }
      @if (canEdit) {
        <spa-image-upload
          class="mt-4 block"
          purpose="QR"
          [label]="settings().qrImageId ? 'Cambiar QR' : 'Subir QR'"
          (picked)="preview($event)"
          (uploaded)="ask($event)"
        />
        <p class="field-hint">JPG, PNG o WebP, cuadrada y de 300 × 300 px como mínimo.</p>
      }
      <p role="status" [class]="notice() ? 'alert alert-success mt-4' : ''">{{ notice() }}</p>
    </section>

    @if (uploaded(); as asset) {
      <sps-modal heading="¿Usar este QR para cobrar?" (dismissed)="cancel()">
        <img
          [src]="candidate()"
          alt="QR que subiste"
          class="mx-auto aspect-square w-full max-w-56 bg-white object-contain"
        />
        <p>
          Antes de guardar, escanéalo con la aplicación de tu banco y comprueba que la cuenta sea la
          tuya. Los pedidos ya cotizados conservan su QR.
        </p>
        <form (submit)="save($event, asset)" novalidate class="space-y-4">
          <sps-text-field
            label="Tu contraseña"
            type="password"
            autocomplete="current-password"
            [control]="password"
          />
          <spa-problem-alert
            class="block empty:hidden"
            [problem]="saving.problem()"
            (reload)="stale()"
          />
          <div class="flex flex-wrap justify-end gap-2">
            <button type="button" class="btn btn-secondary" (click)="cancel()">Volver</button>
            <button class="btn btn-primary" [disabled]="saving.pending()">Usar este QR</button>
          </div>
        </form>
      </sps-modal>
    }
  `,
})
export class QrSettings {
  readonly settings = input.required<OrderSettings>();
  readonly changed = output<OrderSettings>();
  readonly reload = output<void>();
  private readonly api = inject(OrderApi);
  protected readonly canEdit = inject(Session).has('settings.qr.update', 'media.upload');
  protected readonly loading = new Submission();
  protected readonly saving = new Submission();
  protected readonly notice = signal('');
  protected readonly current = signal('');
  protected readonly candidate = signal('');
  protected readonly uploaded = signal<MediaAsset | null>(null);
  protected readonly password = new FormControl('', {
    nonNullable: true,
    validators: Validators.required,
  });

  constructor() {
    effect(() => {
      if (this.settings().qrImageId) {
        // Sin registrar lo que lee la carga: si no, cada respuesta la volvería a pedir.
        untracked(() => void this.load());
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.show(this.current, null);
      this.show(this.candidate, null);
    });
  }

  private async load(): Promise<void> {
    await this.loading.run(async () => this.show(this.current, await this.api.qr()));
  }

  protected preview(file: File): void {
    this.notice.set('');
    this.show(this.candidate, file);
  }

  protected ask(asset: MediaAsset): void {
    this.password.reset();
    this.saving.clear();
    this.uploaded.set(asset);
  }

  protected cancel(): void {
    this.uploaded.set(null);
    this.show(this.candidate, null);
  }

  protected stale(): void {
    this.cancel();
    this.reload.emit();
  }

  protected async save(event: Event, asset: MediaAsset): Promise<void> {
    event.preventDefault();
    this.password.markAsTouched();
    if (this.password.invalid) {
      return;
    }
    const done = await this.saving.run(async () =>
      this.changed.emit(
        await this.api.changeQr(asset.id, this.password.value, this.settings().version),
      ),
    );
    if (done) {
      this.cancel();
      this.notice.set('QR cambiado. Lo verán los pedidos que cotices desde ahora.');
    }
  }

  private show(target: typeof this.current, file: Blob | null): void {
    if (target()) {
      URL.revokeObjectURL(target());
    }
    target.set(file ? URL.createObjectURL(file) : '');
  }
}
