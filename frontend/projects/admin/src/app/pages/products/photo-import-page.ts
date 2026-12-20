import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Submission } from 'shared';
import { ADMIN } from '../../core/api';
import { ProductOptions } from '../../core/product-api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { ProblemAlert } from '../../layout/problem-alert';

interface PhotoRow {
  number: number;
  fileName: string;
  productId: string | null;
  productName: string | null;
  action: 'ADD' | 'REPLACE' | 'ERROR';
  reason: string;
  result: 'APPLIED' | 'FAILED' | null;
  failure: string | null;
}
interface PhotoImport {
  id: string;
  status: 'PREVIEW' | 'APPLYING' | 'DONE';
  ready: number;
  errors: number;
  applied: number;
  failed: number;
  pending: number;
  files: PhotoRow[];
}

@Component({
  selector: 'spa-photo-import-page',
  imports: [RouterLink, LoadState, ProblemAlert],
  template: `
    <a class="btn-link" routerLink="/productos">← Productos</a>
    <h1 class="text-2xl font-semibold">Subir fotos en ZIP</h1>
    <p class="mt-1 text-ink-muted">
      Nombra cada foto con el código del producto y sube las de una marca a la vez.
    </p>
    <form class="card mt-5" (submit)="review($event)">
      <dl id="names" class="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        <dt class="font-semibold">MM-001.jpg</dt>
        <dd>Foto principal del producto con código MM-001.</dd>
        <dt class="font-semibold">MM-001-2.jpg</dt>
        <dd>Su segunda foto. Así hasta la 10.</dd>
      </dl>
      <p id="limits" class="mt-3 text-sm text-ink-muted">
        Hasta 200 fotos JPG, PNG o WebP de 15 MB cada una, en un .zip de 50 MB. Si el código lleva
        «/», escribe «_».
      </p>
      <spa-load-state [resource]="options" />
      <div class="mt-4 grid items-end gap-3 md:grid-cols-[1fr_2fr_auto]">
        <div>
          <label for="marca" class="field-label">Marca</label>
          <select
            #brand
            id="marca"
            class="input"
            [disabled]="busy()"
            (change)="choose(brand.value, file())"
          >
            <option value="">Elige una marca</option>
            @for (option of brands(); track option.id) {
              <option [value]="option.id">{{ option.name }}</option>
            }
          </select>
        </div>
        <div class="min-w-0">
          <label for="file" class="field-label">Archivo .zip</label>
          <input
            #picker
            id="file"
            type="file"
            accept=".zip"
            class="input"
            aria-describedby="names limits"
            [disabled]="busy()"
            (change)="choose(brandId(), picker.files?.item(0))"
          />
        </div>
        <button class="btn btn-primary" [disabled]="!brandId() || !file() || busy()">
          {{ send.pending() ? 'Revisando…' : 'Ver vista previa' }}
        </button>
      </div>
      <spa-problem-alert [problem]="send.problem()" />
    </form>
    @if (job() && !file()) {
      <spa-load-state [resource]="saved" />
      @if (current(); as data) {
        <h2 class="mt-7 text-xl font-semibold">
          {{ data.status === 'DONE' ? 'Resultado' : 'Vista previa' }}
        </h2>
        <div role="status">
          @switch (data.status) {
            @case ('PREVIEW') {
              <p class="mt-1">
                {{ data.ready }} de {{ data.files.length }} fotos tienen su producto. Todavía no se
                guardó ninguna.
              </p>
            }
            @case ('APPLYING') {
              <p class="mt-1">
                Procesadas {{ data.ready - data.pending }} de {{ data.ready }}.
                {{ saving.pending() ? 'No cierres esta página.' : 'Falta terminar.' }}
              </p>
            }
            @case ('DONE') {
              <p class="alert mt-2" [class]="data.failed ? 'alert-error' : 'alert-success'">
                {{
                  data.applied === 1
                    ? 'Se guardó 1 foto.'
                    : 'Se guardaron ' + data.applied + ' fotos.'
                }}
                @if (data.failed) {
                  {{
                    data.failed === 1
                      ? '1 no se pudo guardar.'
                      : data.failed + ' no se pudieron guardar.'
                  }}
                }
              </p>
            }
          }
        </div>
        @if (
          data.pending && session.has('catalog.import.confirm', 'products.update', 'media.upload')
        ) {
          <button
            type="button"
            class="btn btn-primary mt-4"
            [disabled]="busy()"
            (click)="save(data.id)"
          >
            {{
              saving.pending()
                ? 'Guardando…'
                : data.status === 'APPLYING'
                  ? 'Continuar'
                  : data.pending === 1
                    ? 'Guardar 1 foto'
                    : 'Guardar ' + data.pending + ' fotos'
            }}
          </button>
        }
        <spa-problem-alert [problem]="saving.problem()" />
        <ul class="mt-5 divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10">
          @for (photo of data.files; track photo.number) {
            <li class="grid gap-1 p-4 [overflow-wrap:anywhere] md:grid-cols-3 md:gap-4">
              <span>{{ photo.fileName }}</span>
              @if (photo.productId) {
                <a class="link" [routerLink]="['/productos', photo.productId]">{{
                  photo.productName
                }}</a>
              } @else {
                <span class="text-ink-muted">Sin producto</span>
              }
              <div>
                <strong>{{
                  photo.result
                    ? results[photo.result]
                    : photo.action === 'ERROR'
                      ? 'No se guardará'
                      : 'Lista'
                }}</strong>
                <p class="text-sm">{{ photo.failure ?? photo.reason }}</p>
              </div>
            </li>
          }
        </ul>
      }
    }
  `,
})
export class PhotoImportPage {
  readonly job = input<string>();
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  protected readonly session = inject(Session);
  protected readonly send = new Submission();
  protected readonly saving = new Submission();
  protected readonly busy = computed(() => this.send.pending() || this.saving.pending());
  protected readonly brandId = signal('');
  protected readonly file = signal<File | null>(null);
  protected readonly results = { APPLIED: 'Guardada', FAILED: 'No se guardó' };
  private readonly base = `${ADMIN}/imports/photos`;

  protected readonly options = httpResource<ProductOptions>(() => `${ADMIN}/products/options`);
  protected readonly brands = computed(() =>
    this.options.hasValue() ? this.options.value()!.brands : [],
  );
  protected readonly saved = httpResource<PhotoImport>(() => {
    const job = this.job();
    return job && !this.file() ? `${this.base}/${encodeURIComponent(job)}` : undefined;
  });
  private readonly progress = linkedSignal<string | undefined, PhotoImport | null>({
    source: this.job,
    computation: () => null,
  });
  protected readonly current = computed(
    () => this.progress() ?? (this.saved.hasValue() ? this.saved.value()! : null),
  );

  protected choose(brandId: string, file?: File | null) {
    this.send.clear();
    this.brandId.set(brandId);
    this.file.set(file ?? null);
  }

  protected async review(event: Event) {
    event.preventDefault();
    const file = this.file();
    if (!file) return;
    await this.send.run(async () => {
      const data = new FormData();
      data.append('brandId', this.brandId());
      data.append('file', file);
      const result = await firstValueFrom(this.http.post<PhotoImport>(this.base, data));
      await this.router.navigate(['/productos/fotos'], { queryParams: { job: result.id } });
      this.file.set(null);
    });
  }

  /** El servidor guarda por partes: se repite hasta que no quede ninguna foto. */
  protected async save(id: string) {
    await this.saving.run(async () => {
      let result: PhotoImport;
      do {
        result = await firstValueFrom(
          this.http.post<PhotoImport>(`${this.base}/${id}/confirm`, null),
        );
        this.progress.set(result);
      } while (result.pending);
    });
  }
}
