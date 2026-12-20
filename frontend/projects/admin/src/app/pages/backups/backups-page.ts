import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Modal, Submission, TextField } from 'shared';
import { ADMIN, Page } from '../../core/api';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { Pagination } from '../../layout/pagination';
import { ProblemAlert } from '../../layout/problem-alert';
import { BackupSchedule } from './backup-schedule';

interface Backup {
  id: string;
  origin: 'MANUAL' | 'SCHEDULED' | 'BEFORE_RESTORE';
  status: 'REQUESTED' | 'RUNNING' | 'READY' | 'FAILED';
  requestedBy: string | null;
  requestedAt: string;
  sizeBytes: number | null;
  fileName: string | null;
  schemaVersion: number | null;
  checksum: string | null;
  notice: string | null;
  copiedAt: string | null;
}
interface Overview {
  backups: Page<Backup>;
  workerOnline: boolean;
  restoreRequest: {
    id: string;
    fileName: string;
    backupDate: string;
    requestedBy: string;
    requestedAt: string;
  } | null;
}

const POLL_MS = 3000;

@Component({
  selector: 'spa-backups-page',
  imports: [
    BackupSchedule,
    DatePipe,
    LoadState,
    Modal,
    Pagination,
    ProblemAlert,
    ReactiveFormsModule,
    TextField,
  ],
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold">Respaldos</h1>
      @if (session.has('backups.create')) {
        <button
          type="button"
          class="btn btn-primary"
          [disabled]="working() || creating.pending()"
          (click)="create()"
        >
          {{ working() ? 'Creando respaldo…' : 'Crear respaldo' }}
        </button>
      }
    </div>
    <p class="mt-1 max-w-3xl text-ink-muted">
      El ZIP guarda marcas, productos, precios, fotos, combos, ajustes, textos y QR. También incluye
      cuentas y pedidos. Guárdalo en un lugar privado.
    </p>
    @if (session.has('backups.download')) {
      <details class="mt-4 max-w-3xl rounded-brand bg-surface p-4 ring-1 ring-ink/10">
        <summary class="cursor-pointer font-semibold text-primary">
          Cómo llevar la tienda a otro equipo
        </summary>
        <ol class="mt-3 list-decimal space-y-2 pl-5">
          <li>Revisa los datos de prueba y crea un respaldo después del último cambio.</li>
          <li>Descarga el ZIP sin cambiarle el nombre. Guarda una copia fuera de Docker.</li>
          <li>
            En el destino, instala la misma versión o una más nueva. Quien administra el equipo debe
            comprobar el archivo antes de restaurarlo.
          </li>
        </ol>
        <p class="mt-3 text-sm">
          Restaurar reemplaza los datos del destino, incluidos los usuarios y pedidos. El dominio,
          el correo y las claves se configuran aparte.
        </p>
      </details>
    }
    <spa-problem-alert class="mt-4 block empty:hidden" [problem]="creating.problem()" />
    <p role="status" [class]="notice() ? 'alert alert-success mt-4' : ''">{{ notice() }}</p>

    <div class="mt-6 grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
      <section aria-labelledby="saved">
        <h2 id="saved" class="mb-3 text-xl font-semibold">Respaldos guardados</h2>
        <spa-load-state [resource]="overview" />
        @if (overview.hasValue()) {
          @let data = overview.value();
          @if (!data.workerOnline) {
            <p class="alert alert-error mb-4">
              El servicio que crea los respaldos no responde. Avisa a quien administra el servidor.
            </p>
          }
          @if (data.restoreRequest; as request) {
            <div class="alert mb-4 border-warning/50 bg-warning/5">
              <p>
                {{ request.requestedBy }} pidió restaurar el respaldo del
                {{ request.backupDate | date }}. Todavía no cambió nada: la restauración la ejecuta
                quien administra el servidor.
              </p>
              @if (session.has('backups.restore')) {
                <button type="button" class="btn-link" (click)="cancelRestore(request.id)">
                  Cancelar restauración
                </button>
              }
            </div>
          }
          <ul
            class="divide-y divide-ink/10 rounded-brand bg-surface ring-1 ring-ink/10"
            [attr.aria-busy]="overview.isLoading()"
          >
            @for (backup of data.backups.items; track backup.id) {
              <li class="flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
                <div class="min-w-0 flex-1 basis-60">
                  <p class="font-semibold">{{ backup.requestedAt | date }}</p>
                  <p class="text-sm text-ink-muted">
                    {{ origins[backup.origin]
                    }}{{ backup.requestedBy ? ', ' + backup.requestedBy : '' }}
                  </p>
                  @if (backup.notice) {
                    <p class="text-sm [overflow-wrap:anywhere]">{{ backup.notice }}</p>
                  }
                  @if (
                    backup.status === 'READY' && backup.fileName && session.has('backups.download')
                  ) {
                    <details class="mt-1 text-sm [overflow-wrap:anywhere]">
                      <summary class="cursor-pointer text-primary">Datos del archivo</summary>
                      <p class="mt-2">{{ backup.fileName }}</p>
                      @if (backup.schemaVersion) {
                        <p>Versión de la base de datos {{ backup.schemaVersion }}</p>
                      }
                      @if (backup.checksum) {
                        <p class="mt-1">SHA-256</p>
                        <code class="select-all text-xs">{{ backup.checksum }}</code>
                      }
                    </details>
                  }
                </div>
                @if (backup.status === 'READY') {
                  <p class="text-sm">
                    {{ size(backup.sizeBytes!) }}
                    <span class="block text-ink-muted">{{
                      backup.copiedAt ? 'Con copia externa' : 'Solo en el servidor'
                    }}</span>
                  </p>
                  <div class="flex flex-wrap gap-x-4">
                    @if (session.has('backups.download')) {
                      <a
                        class="btn-link"
                        [href]="base + '/' + backup.id + '/download'"
                        [attr.aria-label]="'Descargar respaldo del ' + (backup.requestedAt | date)"
                        download
                        >Descargar</a
                      >
                    }
                    @if (canRestore() && !data.restoreRequest) {
                      <button
                        type="button"
                        class="btn-link"
                        [attr.aria-label]="'Restaurar respaldo del ' + (backup.requestedAt | date)"
                        (click)="ask(backup)"
                      >
                        Restaurar
                      </button>
                    }
                  </div>
                } @else {
                  <p class="font-semibold">{{ states[backup.status] }}</p>
                }
              </li>
            } @empty {
              <li class="p-4 text-ink-muted">
                Todavía no hay respaldos. El primero se crea a la hora elegida o con el botón.
              </li>
            }
          </ul>
          <spa-pagination [data]="data.backups" (moved)="page.set($event)" />
        }
      </section>
      <spa-backup-schedule />
    </div>

    @if (restoring(); as backup) {
      <sps-modal heading="¿Pedir esta restauración?" (dismissed)="restoring.set(null)">
        <p>
          La tienda volverá a como estaba el {{ backup.requestedAt | date }}. Los pedidos, clientes
          y cambios posteriores dejarán de verse.
        </p>
        <p>
          Quien administra el servidor comprueba el archivo, respalda lo actual y hace el cambio.
          Hasta entonces puedes cancelarlo.
        </p>
        <form (submit)="requestRestore($event, backup)" novalidate class="space-y-4">
          <sps-text-field
            label="Tu contraseña"
            type="password"
            autocomplete="current-password"
            [control]="password"
          />
          <spa-problem-alert class="block empty:hidden" [problem]="sending.problem()" />
          <div class="flex flex-wrap justify-end gap-2">
            <button type="button" class="btn btn-secondary" (click)="restoring.set(null)">
              Volver
            </button>
            <button class="btn btn-primary" [disabled]="sending.pending()">
              Pedir restauración
            </button>
          </div>
        </form>
      </sps-modal>
    }
  `,
})
export class BackupsPage {
  private readonly http = inject(HttpClient);
  protected readonly session = inject(Session);
  protected readonly base = `${ADMIN}/backups`;
  protected readonly page = signal(0);
  protected readonly overview = httpResource<Overview>(() => ({
    url: this.base,
    params: { page: this.page() },
  }));
  protected readonly working = computed(
    () =>
      this.overview.hasValue() &&
      this.overview
        .value()!
        .backups.items.some((b) => b.status === 'REQUESTED' || b.status === 'RUNNING'),
  );
  protected readonly canRestore = computed(
    () => this.session.has('backups.restore') && !!this.session.profile()?.protectedRole,
  );
  protected readonly creating = new Submission();
  protected readonly sending = new Submission();
  protected readonly notice = signal('');
  protected readonly restoring = signal<Backup | null>(null);
  protected readonly password = new FormControl('', {
    nonNullable: true,
    validators: Validators.required,
  });
  protected readonly origins = {
    MANUAL: 'Creado a mano',
    SCHEDULED: 'Diario',
    BEFORE_RESTORE: 'Anterior a una restauración',
  };
  protected readonly states = {
    REQUESTED: 'En espera',
    RUNNING: 'Creando…',
    READY: 'Listo',
    FAILED: 'Falló',
  };

  constructor() {
    // Mientras se crea uno, la lista se actualiza sola.
    const timer = setInterval(() => {
      if (this.working() && !this.overview.isLoading()) {
        this.overview.reload();
      }
    }, POLL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected size(bytes: number): string {
    const megabytes = bytes / (1024 * 1024);
    return `${megabytes.toLocaleString('es-BO', { maximumFractionDigits: megabytes < 10 ? 1 : 0 })} MB`;
  }

  protected async create(): Promise<void> {
    this.notice.set('');
    await this.creating.run(() => firstValueFrom(this.http.post(this.base, null)));
    this.page.set(0);
    this.overview.reload();
  }

  protected ask(backup: Backup): void {
    this.notice.set('');
    this.password.reset();
    this.sending.clear();
    this.restoring.set(backup);
  }

  protected async requestRestore(event: Event, backup: Backup): Promise<void> {
    event.preventDefault();
    this.password.markAsTouched();
    if (this.password.invalid) {
      return;
    }
    const done = await this.sending.run(() =>
      firstValueFrom(
        this.http.post(`${this.base}/${backup.id}/restore-requests`, {
          currentPassword: this.password.value,
        }),
      ),
    );
    if (done) {
      this.restoring.set(null);
      this.notice.set('Restauración pedida. Avisa a quien administra el servidor.');
      this.overview.reload();
    }
  }

  protected async cancelRestore(id: string): Promise<void> {
    const done = await this.creating.run(() =>
      firstValueFrom(this.http.delete(`${this.base}/restore-requests/${id}`)),
    );
    this.notice.set(done ? 'Restauración cancelada.' : '');
    this.overview.reload();
  }
}
