import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatAmount, formatBs, Submission } from 'shared';
import { ADMIN, Page } from '../../core/api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { Pagination } from '../../layout/pagination';
import { ProblemAlert } from '../../layout/problem-alert';

interface Summary {
  id: string;
  status: 'PREVIEW' | 'APPLYING' | 'DONE';
  expiresAt: string;
  creates: number;
  updates: number;
  errors: number;
  unchanged: number;
  applied: number;
  failed: number;
  pending: number;
}
interface Row {
  number: number;
  action: 'CREATE' | 'UPDATE' | 'ERROR' | 'UNCHANGED';
  brand: string;
  name: string;
  sku: string;
  currency: string | null;
  basePrice: string | null;
  price: string | null;
  reason: string;
  result: 'APPLIED' | 'FAILED' | null;
  failure: string | null;
}

@Component({
  selector: 'spa-import-page',
  imports: [RouterLink, DatePipe, ProblemAlert, LoadState, Pagination],
  template: `
    <a class="btn-link" routerLink="/productos">← Productos</a>
    <h1 class="text-2xl font-semibold">Importar Excel</h1>
    <p class="mt-1 text-ink-muted">
      Primero revisas los cambios y después los guardas. Importar nunca publica, archiva ni elimina
      productos.
    </p>
    <section class="card mt-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <label for="file" class="field-label">Archivo de productos</label>
          <p id="limits" class="text-sm text-ink-muted">
            Hasta 1.000 filas y 5 MB en formato .xlsx. Las celdas vacías conservan los datos
            actuales.
          </p>
        </div>
        <a class="link" href="/api/v1/admin/imports/template" download>Descargar plantilla</a>
      </div>
      <div class="mt-4 flex flex-wrap items-center gap-3">
        <input
          id="file"
          type="file"
          accept=".xlsx"
          class="input min-w-0 flex-1 basis-64"
          aria-describedby="limits"
          #picker
          [disabled]="send.pending() || saving.pending()"
          (change)="choose(picker.files?.item(0))"
        />
        <button
          type="button"
          class="btn btn-primary"
          [disabled]="!file() || send.pending() || saving.pending()"
          (click)="review()"
        >
          {{ send.pending() ? 'Revisando…' : 'Ver vista previa' }}
        </button>
      </div>
      <spa-problem-alert [problem]="send.problem()" />
    </section>
    @if (job() && !file()) {
      <spa-load-state [resource]="preview" />
      @if (preview.hasValue()) {
        @let data = preview.value();
        @let summary = progress() ?? data.summary;
        @let total = summary.creates + summary.updates;
        <h2 class="mt-7 text-xl font-semibold">
          {{ summary.status === 'DONE' ? 'Resultado' : 'Vista previa' }}
        </h2>
        <div role="status">
          @switch (summary.status) {
            @case ('PREVIEW') {
              <p class="mt-1 text-sm text-ink-muted">
                Disponible hasta el {{ summary.expiresAt | date }}. El catálogo sigue sin cambios.
              </p>
            }
            @case ('APPLYING') {
              <p class="mt-1">
                Guardados {{ total - summary.pending }} de {{ total }}.
                {{ saving.pending() ? 'No cierres esta página.' : 'Falta terminar.' }}
              </p>
            }
            @case ('DONE') {
              <p class="alert mt-2" [class]="summary.failed ? 'alert-error' : 'alert-success'">
                {{
                  summary.applied === 1
                    ? 'Se guardó 1 producto.'
                    : 'Se guardaron ' + summary.applied + ' productos.'
                }}
                @if (summary.failed) {
                  {{
                    summary.failed === 1
                      ? '1 fila no se pudo guardar'
                      : summary.failed + ' filas no se pudieron guardar'
                  }}: descarga el informe para ver el motivo.
                }
                @if (summary.creates) {
                  Los nuevos quedan en borrador hasta que los publiques.
                }
              </p>
            }
          }
        </div>
        @if (summary.pending && session.has('catalog.import.confirm')) {
          <div class="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              class="btn btn-primary"
              [disabled]="saving.pending()"
              (click)="save(summary.id)"
            >
              {{
                saving.pending()
                  ? 'Guardando…'
                  : summary.status === 'APPLYING'
                    ? 'Continuar'
                    : summary.pending === 1
                      ? 'Guardar 1 producto'
                      : 'Guardar ' + summary.pending + ' productos'
              }}
            </button>
            @if (summary.errors) {
              <p class="text-sm">Las filas con errores no se guardan.</p>
            }
          </div>
        }
        <spa-problem-alert [problem]="saving.problem()" />
        <div class="my-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          @for (
            stat of [
              ['Nuevos', summary.creates],
              ['Con cambios', summary.updates],
              ['Sin cambios', summary.unchanged],
              ['Con errores', summary.errors],
            ];
            track stat[0]
          ) {
            <div class="card">
              <span class="block text-sm">{{ stat[0] }}</span><strong class="text-2xl">{{
                stat[1]
              }}</strong>
            </div>
          }
        </div>
        @if (summary.errors || summary.failed) {
          <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
            <label class="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                [checked]="errorsOnly()"
                (change)="errorsOnly.set(!errorsOnly())"
              />
              Solo filas con errores
            </label>
            <a class="btn btn-secondary" [href]="base + '/' + summary.id + '/errors'" download
              >Descargar errores</a
            >
          </div>
        }
        <ul
          class="divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10"
          [attr.aria-busy]="preview.isLoading()"
        >
          @for (row of data.rows.items; track row.number) {
            <li class="grid gap-3 p-4 [overflow-wrap:anywhere] md:grid-cols-[2fr_1fr_2fr]">
              <div>
                <p class="text-sm text-ink-muted">
                  Fila {{ row.number }} · {{ row.brand }} · {{ row.sku }}
                </p>
                <strong>{{ row.name || 'Sin nombre' }}</strong>
              </div>
              <div>
                @if (row.price && row.basePrice) {
                  <p class="font-semibold">{{ bs(row.price) }}</p>
                  @if (row.currency !== 'BOB') {
                    <p class="text-sm">{{ row.currency }} {{ amount(row.basePrice) }}</p>
                  }
                }
              </div>
              <div>
                <strong>{{ row.result ? results[row.result] : labels[row.action] }}</strong>
                <p class="text-sm">{{ row.failure ?? row.reason }}</p>
              </div>
            </li>
          }
        </ul>
        <spa-pagination [data]="data.rows" (moved)="page.set($event)" />
      }
    }
  `,
})
export class ImportPage {
  readonly job = input<string>();
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  protected readonly file = signal<File | null>(null);
  protected readonly session = inject(Session);
  protected readonly send = new Submission();
  protected readonly saving = new Submission();
  /** Avance mientras se guarda: evita volver a pedir las filas en cada paso. */
  protected readonly progress = linkedSignal<string | undefined, Summary | null>({
    source: this.job,
    computation: () => null,
  });
  protected readonly base = ADMIN + '/imports';
  protected readonly errorsOnly = linkedSignal({ source: this.job, computation: () => false });
  protected readonly page = linkedSignal({
    source: () => [this.job(), this.errorsOnly()],
    computation: () => 0,
  });
  protected readonly bs = formatBs;
  protected readonly amount = formatAmount;
  protected readonly labels = {
    CREATE: 'Nuevo',
    UPDATE: 'Con cambios',
    UNCHANGED: 'Sin cambios',
    ERROR: 'Error',
  };
  protected readonly results = { APPLIED: 'Guardado', FAILED: 'No se guardó' };
  protected readonly preview = httpResource<{ summary: Summary; rows: Page<Row> }>(() => {
    const job = this.job();
    return job && !this.file()
      ? {
          url: this.base + '/' + encodeURIComponent(job),
          params: { page: this.page(), errorsOnly: this.errorsOnly() },
        }
      : undefined;
  });

  protected choose(file?: File | null) {
    this.send.clear();
    this.file.set(file ?? null);
  }

  /** El servidor guarda por partes: se repite hasta que no quede ninguna fila. */
  protected async save(id: string) {
    await this.saving.run(async () => {
      let summary: Summary;
      do {
        summary = await firstValueFrom(this.http.post<Summary>(`${this.base}/${id}/confirm`, null));
        this.progress.set(summary);
      } while (summary.pending);
    });
    this.preview.reload();
  }

  protected async review() {
    const file = this.file();
    if (!file) return;
    await this.send.run(async () => {
      const data = new FormData();
      data.append('file', file);
      const result = await firstValueFrom(this.http.post<Summary>(this.base, data));
      await this.router.navigate(['/productos/excel'], { queryParams: { job: result.id } });
      this.file.set(null);
    });
  }
}
