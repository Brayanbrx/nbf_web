import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { Modal, Picture, controlError } from 'shared';
import { startWith, switchMap } from 'rxjs';
import { MEDIA_PURPOSES, MediaAsset, MediaPurpose } from '../core/catalog-api';
import { Session } from '../core/session';
import { ImageGallery } from './image-gallery';
import { ImageUpload } from './image-upload';

let nextId = 0;

/** Campo de imagen: subir una nueva, elegir una ya subida o dejarlo vacío. */
@Component({
  selector: 'spa-image-field',
  imports: [ImageGallery, ImageUpload, Modal, Picture],
  host: { class: 'block' },
  template: `
    <div role="group" [attr.aria-labelledby]="id" [attr.aria-describedby]="id + '-help'">
      <p [id]="id" class="field-label">
        {{ label() }}
        @if (optional()) {
          <span class="font-normal text-ink-muted">(opcional)</span>
        }
      </p>
      @if (value()?.image; as image) {
        <sps-picture
          class="mb-3 inline-block rounded-brand border border-ink/15 bg-surface-alt p-2"
          imageClass="max-h-32 w-auto max-w-full"
          sizes="20rem"
          [image]="image"
          [alt]="'Imagen actual: ' + value()!.originalName"
        />
      }
      <div class="flex flex-wrap items-start gap-2">
        @if (session.has('media.upload')) {
          <spa-image-upload
            [purpose]="purpose()"
            [label]="value() ? 'Cambiar imagen' : 'Subir imagen'"
            (uploaded)="set($event)"
          />
        }
        @if (session.has('media.read')) {
          <button type="button" class="btn btn-secondary" (click)="choosing.set(true)">
            Elegir una ya subida
          </button>
        }
        @if (value()) {
          <button type="button" class="btn-link" (click)="set(null)">Quitar</button>
        }
      </div>
      <p [id]="id + '-help'" [class]="error() ? 'field-error' : 'field-hint'">
        {{ error() ?? hint() }}
      </p>
    </div>
    @if (choosing()) {
      <sps-modal [heading]="'Elegir: ' + label()" (dismissed)="choosing.set(false)">
        <spa-image-gallery
          class="max-h-[60dvh] overflow-y-auto p-1"
          [purpose]="purpose()"
          action="Elegir"
          (picked)="set($event)"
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
export class ImageField {
  readonly control = input.required<FormControl<MediaAsset | null>>();
  readonly label = input.required<string>();
  readonly purpose = input.required<MediaPurpose>();
  readonly optional = input(false);

  protected readonly session = inject(Session);
  protected readonly id = `spa-image-${nextId++}`;
  protected readonly choosing = signal(false);
  protected readonly hint = computed(
    () => MEDIA_PURPOSES.find((purpose) => purpose.value === this.purpose())!.hint,
  );
  protected readonly value = toSignal(
    toObservable(this.control).pipe(
      switchMap((control) => control.valueChanges.pipe(startWith(control.value))),
    ),
  );
  protected readonly error = controlError(
    computed(() => this.control()),
    computed(() => 'La imagen no es válida.'),
  );

  protected set(asset: MediaAsset | null): void {
    this.choosing.set(false);
    this.control().setValue(asset);
    this.control().markAsDirty();
  }
}
