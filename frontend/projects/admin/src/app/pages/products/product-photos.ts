import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  Validators,
} from '@angular/forms';
import { Modal, Picture, TextField, controlError } from 'shared';
import { map, startWith, switchMap } from 'rxjs';
import { MediaAsset } from '../../core/catalog-api';
import { Session } from '../../core/session';
import { ImageGallery } from '../../layout/image-gallery';
import { ImageUpload } from '../../layout/image-upload';
import { OrderButtons } from '../../layout/order-buttons';

export interface PhotoControls {
  imageId: FormControl<MediaAsset | null>;
  alt: FormControl<string>;
}

/** El control se llama como el campo de la API para que sus errores lleguen a la foto correcta. */
export function photoGroup(
  fb: NonNullableFormBuilder,
  image: MediaAsset,
  alt: string,
): FormGroup<PhotoControls> {
  return fb.group({
    imageId: new FormControl<MediaAsset | null>(image),
    alt: fb.control(alt, Validators.maxLength(200)),
  });
}

const MAX_PHOTOS = 10;

/** Fotos de un producto o de un combo, en orden: la primera es la principal. */
@Component({
  selector: 'spa-product-photos',
  imports: [ImageGallery, ImageUpload, Modal, OrderButtons, Picture, TextField],
  host: { class: 'block' },
  template: `
    <section class="card space-y-4" aria-labelledby="fotos">
      <div>
        <h2 id="fotos" class="font-semibold">Fotos</h2>
        <p class="text-sm text-ink-muted">
          La primera es la principal. Mínimo 600 × 600 px; hasta {{ max }} fotos.
        </p>
      </div>
      @if (items().length) {
        <ol class="space-y-4">
          @for (photo of items(); track photo; let index = $index) {
            <li class="flex flex-wrap items-start gap-4 border-b border-ink/10 pb-4">
              <div class="w-28 shrink-0">
                @if (photo.controls.imageId.value?.image; as image) {
                  <sps-picture
                    class="grid h-28 place-items-center bg-surface-alt"
                    imageClass="max-h-28 w-auto max-w-full"
                    sizes="7rem"
                    [image]="image"
                    [alt]="
                      'Foto ' + (index + 1) + ': ' + photo.controls.imageId.value!.originalName
                    "
                  />
                }
                @if (index === 0) {
                  <p class="mt-1 text-center text-sm font-medium">Principal</p>
                }
              </div>
              <div class="min-w-48 grow space-y-2">
                <sps-text-field
                  [label]="'Descripción de la foto ' + (index + 1)"
                  [hint]="'Para quien no puede verla. Vacía: «' + productName() + '».'"
                  [optional]="true"
                  [control]="photo.controls.alt"
                />
                @if (errorOf(photo); as message) {
                  <p class="field-error" role="alert">{{ message }}</p>
                }
                <div class="flex flex-wrap items-center gap-3">
                  <spa-order-buttons
                    [name]="'foto ' + (index + 1)"
                    [index]="index"
                    [count]="items().length"
                    (moved)="move(index, $event)"
                  />
                  <button
                    type="button"
                    class="btn-link"
                    [attr.aria-label]="'Quitar foto ' + (index + 1)"
                    (click)="remove(index)"
                  >
                    Quitar
                  </button>
                </div>
              </div>
            </li>
          }
        </ol>
      }
      @if (error(); as message) {
        <p class="field-error" role="alert">{{ message }}</p>
      }
      @if (items().length < max) {
        <div class="flex flex-wrap items-start gap-2">
          @if (session.has('media.upload')) {
            <spa-image-upload purpose="PRODUCT" label="Subir foto" (uploaded)="add($event)" />
          }
          @if (session.has('media.read')) {
            <button type="button" class="btn btn-secondary" (click)="choosing.set(true)">
              Elegir una ya subida
            </button>
          }
        </div>
      }
      <p role="status" class="text-sm text-ink-muted">{{ notice() }}</p>
    </section>
    @if (choosing()) {
      <sps-modal heading="Elegir foto" (dismissed)="choosing.set(false)">
        <spa-image-gallery
          class="max-h-[60dvh] overflow-y-auto p-1"
          purpose="PRODUCT"
          action="Elegir"
          (picked)="add($event)"
        />
        <div class="flex justify-end">
          <button type="button" class="btn btn-secondary" (click)="choosing.set(false)">
            Cancelar
          </button>
        </div>
      </sps-modal>
    }
  `,
})
export class ProductPhotos {
  readonly photos = input.required<FormArray<FormGroup<PhotoControls>>>();
  readonly productName = input.required<string>();

  protected readonly session = inject(Session);
  protected readonly max = MAX_PHOTOS;
  protected readonly choosing = signal(false);
  protected readonly notice = signal('');
  protected readonly items = toSignal(
    toObservable(this.photos).pipe(
      switchMap((array) =>
        array.valueChanges.pipe(
          startWith(null),
          map(() => [...array.controls]),
        ),
      ),
    ),
    { initialValue: [] },
  );
  protected readonly error = controlError(
    computed(() => this.photos()),
    computed(() => ''),
  );
  private readonly fb = inject(NonNullableFormBuilder);

  protected errorOf(photo: FormGroup<PhotoControls>): string | null {
    return photo.controls.imageId.errors?.['server'] ?? null;
  }

  protected add(asset: MediaAsset): void {
    this.choosing.set(false);
    if (this.items().some((photo) => photo.controls.imageId.value?.id === asset.id)) {
      this.notice.set('Esa foto ya está en la lista.');
      return;
    }
    this.photos().push(photoGroup(this.fb, asset, ''));
    this.changed('Foto añadida. Falta guardar los cambios.');
  }

  protected remove(index: number): void {
    this.photos().removeAt(index);
    this.changed('Foto quitada. Falta guardar los cambios.');
  }

  protected move(index: number, step: -1 | 1): void {
    const photo = this.photos().at(index);
    this.photos().removeAt(index, { emitEvent: false });
    this.photos().insert(index + step, photo);
    this.changed('');
  }

  private changed(notice: string): void {
    this.photos().markAsDirty();
    this.notice.set(notice);
  }
}
