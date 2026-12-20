import { Component, inject, input, output, signal } from '@angular/core';
import { Submission } from 'shared';
import { CatalogApi, MediaAsset, MediaPurpose } from '../core/catalog-api';
import { ProblemAlert } from './problem-alert';

/** Igual que la API: 15 MB por archivo. Se comprueba antes para no esperar una subida inútil. */
const MAX_BYTES = 15 * 1024 * 1024;

@Component({
  selector: 'spa-image-upload',
  imports: [ProblemAlert],
  template: `
    <button
      type="button"
      class="btn btn-secondary"
      [disabled]="uploading.pending()"
      (click)="file.click()"
    >
      {{ uploading.pending() ? 'Procesando imagen…' : label() }}
    </button>
    <input
      #file
      type="file"
      hidden
      accept="image/jpeg,image/png,image/webp"
      (change)="upload(file)"
    />
    @if (error()) {
      <p class="field-error" role="alert">{{ error() }}</p>
    }
    <spa-problem-alert class="mt-2 block empty:hidden" [problem]="uploading.problem()" />
  `,
})
export class ImageUpload {
  readonly purpose = input.required<MediaPurpose | 'QR'>();
  readonly label = input('Subir imagen');
  /** El archivo elegido, para mostrarlo: una imagen privada no tiene dirección pública. */
  readonly picked = output<File>();
  readonly uploaded = output<MediaAsset>();

  protected readonly uploading = new Submission();
  protected readonly error = signal('');
  private readonly api = inject(CatalogApi);

  protected async upload(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    // Permite elegir otra vez el mismo archivo después de un error.
    input.value = '';
    this.error.set('');
    this.uploading.clear();
    if (!file) {
      return;
    }
    if (file.size > MAX_BYTES) {
      this.error.set('La imagen pesa más de 15 MB.');
      return;
    }
    this.picked.emit(file);
    await this.uploading.run(async () =>
      this.uploaded.emit(await this.api.uploadImage(this.purpose(), file)),
    );
  }
}
