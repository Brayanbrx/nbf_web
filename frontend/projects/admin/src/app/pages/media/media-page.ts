import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { Modal, Submission } from 'shared';
import { CatalogApi, MEDIA_PURPOSES, MediaAsset, MediaPurpose } from '../../core/catalog-api';
import { Session } from '../../core/session';
import { ImageGallery } from '../../layout/image-gallery';
import { ImageUpload } from '../../layout/image-upload';
import { ProblemAlert } from '../../layout/problem-alert';

@Component({
  selector: 'spa-media-page',
  imports: [ImageGallery, ImageUpload, Modal, ProblemAlert],
  template: `
    <h1 class="text-2xl font-semibold">Imágenes</h1>
    <p class="mt-1 max-w-2xl text-ink-muted">
      JPG, PNG o WebP de hasta 15 MB. Al subirlas se crean versiones ligeras para la tienda y se
      quitan los datos de la cámara y la ubicación.
    </p>
    <div class="mt-6 max-w-xs">
      <label for="purpose" class="field-label">Mostrar</label>
      <select #select id="purpose" class="input" (change)="show(select.value)">
        @for (option of purposes; track option.value) {
          <option [value]="option.value">{{ option.label }}</option>
        }
      </select>
    </div>
    <p class="field-hint">{{ hint() }}</p>
    @if (session.has('media.upload')) {
      <spa-image-upload class="mt-4 block" [purpose]="purpose()" (uploaded)="added($event)" />
    }
    <p role="status" [class]="notice() ? 'alert alert-success mt-4 max-w-3xl' : ''">
      {{ notice() }}
    </p>
    <spa-image-gallery
      class="mt-6"
      [purpose]="purpose()"
      [action]="session.has('media.delete') ? 'Eliminar' : ''"
      (picked)="ask($event)"
    />
    @if (deleting(); as asset) {
      <sps-modal heading="¿Eliminar esta imagen?" (dismissed)="deleting.set(null)">
        <p class="break-words">
          Se borrará «{{ asset.originalName }}» con todas sus versiones. No se puede deshacer.
        </p>
        <spa-problem-alert class="block empty:hidden" [problem]="removing.problem()" />
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="btn btn-secondary" (click)="deleting.set(null)">
            Cancelar
          </button>
          <button
            type="button"
            class="btn btn-danger"
            [disabled]="removing.pending()"
            (click)="remove(asset)"
          >
            Eliminar
          </button>
        </div>
      </sps-modal>
    }
  `,
})
export class MediaPage {
  protected readonly session = inject(Session);
  protected readonly purposes = MEDIA_PURPOSES;
  protected readonly purpose = signal<MediaPurpose>(MEDIA_PURPOSES[0].value);
  protected readonly hint = computed(
    () => MEDIA_PURPOSES.find((option) => option.value === this.purpose())!.hint,
  );
  protected readonly notice = signal('');
  protected readonly deleting = signal<MediaAsset | null>(null);
  protected readonly removing = new Submission();
  private readonly gallery = viewChild.required(ImageGallery);
  private readonly api = inject(CatalogApi);

  protected show(purpose: string): void {
    this.notice.set('');
    this.purpose.set(purpose as MediaPurpose);
  }

  protected added(asset: MediaAsset): void {
    this.notice.set(`Imagen lista: ${asset.originalName}.`);
    this.gallery().reload();
  }

  protected ask(asset: MediaAsset): void {
    this.notice.set('');
    this.removing.clear();
    this.deleting.set(asset);
  }

  protected async remove(asset: MediaAsset): Promise<void> {
    if (await this.removing.run(() => this.api.deleteImage(asset))) {
      this.deleting.set(null);
      this.notice.set('Imagen eliminada.');
      this.gallery().reload();
    }
  }
}
