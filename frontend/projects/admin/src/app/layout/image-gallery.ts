import { httpResource } from '@angular/common/http';
import { Component, input, linkedSignal, output } from '@angular/core';
import { Picture } from 'shared';
import { ADMIN, Page } from '../core/api';
import { MediaAsset, MediaPurpose } from '../core/catalog-api';
import { LoadState } from './load-state';
import { Pagination } from './pagination';

/** Imágenes ya subidas para un uso, con una acción por imagen (elegir o eliminar). */
@Component({
  selector: 'spa-image-gallery',
  imports: [LoadState, Pagination, Picture],
  host: { class: 'block' },
  template: `
    <spa-load-state [resource]="images" />
    @if (images.hasValue()) {
      @if (images.value(); as data) {
        @if (data.items.length) {
          <ul class="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4">
            @for (asset of data.items; track asset.id) {
              <li class="flex flex-col rounded-brand bg-surface p-3 ring-1 ring-ink/10">
                @if (asset.image; as image) {
                  <sps-picture
                    class="grid h-28 place-items-center bg-surface-alt"
                    imageClass="max-h-28 w-auto max-w-full object-contain"
                    sizes="10rem"
                    [image]="image"
                    alt=""
                  />
                }
                <p class="mt-2 text-sm break-words">{{ asset.originalName }}</p>
                <p class="text-xs text-ink-muted">{{ asset.width }} × {{ asset.height }} px</p>
                @if (action()) {
                  <button
                    type="button"
                    class="btn-link mt-auto text-sm"
                    [attr.aria-label]="action() + ' ' + asset.originalName"
                    (click)="picked.emit(asset)"
                  >
                    {{ action() }}
                  </button>
                }
              </li>
            }
          </ul>
          @if (data.total > data.items.length) {
            <spa-pagination [data]="data" (moved)="page.set($event)" />
          }
        } @else {
          <p role="status" class="text-ink-muted">Todavía no hay imágenes de este tipo.</p>
        }
      }
    }
  `,
})
export class ImageGallery {
  readonly purpose = input.required<MediaPurpose>();
  readonly action = input('');
  readonly picked = output<MediaAsset>();

  protected readonly page = linkedSignal({ source: this.purpose, computation: () => 0 });
  protected readonly images = httpResource<Page<MediaAsset>>(() => ({
    url: `${ADMIN}/media`,
    params: { purpose: this.purpose(), page: this.page() },
  }));

  reload(): void {
    this.images.reload();
  }
}
