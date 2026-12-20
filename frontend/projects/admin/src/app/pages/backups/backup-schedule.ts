import { HttpClient, httpResource } from '@angular/common/http';
import { Component, effect, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Submission, TextField, requiredText } from 'shared';
import { ADMIN } from '../../core/api';
import { whole } from '../../core/catalog-forms';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { ProblemAlert } from '../../layout/problem-alert';

interface Schedule {
  dailyEnabled: boolean;
  dailyAt: string;
  keepDaily: number;
  keepWeekly: number;
  keepDays: number;
  version: number;
}

/** Respaldo diario: hora y cuánto se conserva. */
@Component({
  selector: 'spa-backup-schedule',
  imports: [LoadState, ProblemAlert, ReactiveFormsModule, TextField],
  host: { class: 'block' },
  template: `
    <form [formGroup]="form" (ngSubmit)="save($event)" novalidate class="card">
      <h2 class="text-lg font-semibold">Respaldo diario</h2>
      <spa-load-state [resource]="schedule" />
      <fieldset class="mt-2 min-w-0 space-y-4" [disabled]="!canEdit">
        <label class="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            class="size-5 shrink-0 accent-primary"
            formControlName="dailyEnabled"
          />
          Crear uno cada día
        </label>
        <div>
          <label for="daily-at" class="field-label">Hora de Bolivia</label>
          <input
            id="daily-at"
            type="time"
            class="input max-w-40"
            formControlName="dailyAt"
            aria-describedby="daily-at-help"
          />
          <p id="daily-at-help" class="field-hint">Mejor de madrugada, con pocas visitas.</p>
        </div>
        <sps-text-field
          label="Días que se conservan"
          hint="El último respaldo de cada uno de esos días."
          patternError="Escribe un número entero entre 1 y 60."
          [control]="form.controls.keepDaily"
        />
        <sps-text-field
          label="Semanas que se conservan"
          hint="El último respaldo de cada una de esas semanas."
          patternError="Escribe un número entero entre 0 y 52."
          [control]="form.controls.keepWeekly"
        />
        <sps-text-field
          label="Días que se conservan los creados a mano"
          hint="También los anteriores a una restauración. El más nuevo nunca se borra."
          patternError="Escribe un número entero entre 1 y 365."
          [control]="form.controls.keepDays"
        />
      </fieldset>
      <spa-problem-alert
        class="mt-4 block empty:hidden"
        [problem]="saving.problem()"
        (reload)="reload()"
      />
      <p role="status" [class]="notice() ? 'alert alert-success mt-4' : ''">{{ notice() }}</p>
      @if (canEdit) {
        <button class="btn btn-secondary mt-6" [disabled]="saving.pending()">
          Guardar horario
        </button>
      }
    </form>
  `,
})
export class BackupSchedule {
  private readonly http = inject(HttpClient);
  private readonly url = `${ADMIN}/backups/schedule`;
  protected readonly canEdit = inject(Session).has('backups.schedule');
  protected readonly saving = new Submission();
  protected readonly notice = signal('');
  protected readonly schedule = httpResource<Schedule>(() => this.url);
  protected readonly form = inject(NonNullableFormBuilder).group({
    dailyEnabled: [true],
    dailyAt: ['', Validators.required],
    keepDaily: ['', [requiredText, whole(1, 60)]],
    keepWeekly: ['', [requiredText, whole(0, 52)]],
    keepDays: ['', [requiredText, whole(1, 365)]],
  });

  constructor() {
    effect(() => {
      const schedule = this.schedule.hasValue() ? this.schedule.value() : undefined;
      if (schedule && !this.form.dirty) {
        this.form.reset({
          dailyEnabled: schedule.dailyEnabled,
          dailyAt: schedule.dailyAt.slice(0, 5),
          keepDaily: String(schedule.keepDaily),
          keepWeekly: String(schedule.keepWeekly),
          keepDays: String(schedule.keepDays),
        });
      }
    });
  }

  protected async save(event: Event): Promise<void> {
    this.notice.set('');
    await this.saving.submit(event, this.form, async () => {
      const form = this.form.getRawValue();
      const saved = await firstValueFrom(
        this.http.put<Schedule>(this.url, {
          ...form,
          keepDaily: Number(form.keepDaily),
          keepWeekly: Number(form.keepWeekly),
          keepDays: Number(form.keepDays),
          version: this.schedule.value()!.version,
        }),
      );
      this.form.markAsPristine();
      this.schedule.set(saved);
      this.notice.set('Horario guardado.');
    });
  }

  protected reload(): void {
    this.saving.clear();
    this.form.markAsPristine();
    this.schedule.reload();
  }
}
