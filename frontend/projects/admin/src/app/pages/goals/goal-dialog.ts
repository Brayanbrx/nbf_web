import { Component, OnInit, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Modal, SelectField, Submission, TextField, requiredText } from 'shared';
import { CatalogApi, WellnessGoal } from '../../core/catalog-api';
import { SLUG_ERROR, SLUG_VALIDATORS, suggestSlug } from '../../core/catalog-forms';
import { ProblemAlert } from '../../layout/problem-alert';

/** Lista cerrada de la API; la tienda dibuja cada ícono. */
export const GOAL_ICONS = [
  { value: 'GENERAL', label: 'Bienestar general' },
  { value: 'ENERGY', label: 'Energía' },
  { value: 'DIGESTION', label: 'Digestión' },
  { value: 'SLEEP', label: 'Descanso' },
  { value: 'SKIN', label: 'Piel' },
  { value: 'IMMUNITY', label: 'Defensas' },
  { value: 'JOINTS', label: 'Articulaciones' },
  { value: 'HEART', label: 'Corazón' },
  { value: 'MIND', label: 'Concentración' },
  { value: 'WEIGHT', label: 'Peso' },
];

@Component({
  selector: 'spa-goal-dialog',
  imports: [ReactiveFormsModule, Modal, ProblemAlert, SelectField, TextField],
  template: `
    <sps-modal
      [heading]="goal() ? 'Editar objetivo' : 'Nuevo objetivo'"
      (dismissed)="closed.emit()"
    >
      <form [formGroup]="form" (ngSubmit)="save($event)" novalidate class="space-y-4">
        <sps-text-field
          label="Nombre"
          hint="Evita prometer resultados de salud: «Energía», no «Cura el cansancio»."
          [control]="form.controls.name"
        />
        <sps-text-field
          label="Dirección en la tienda"
          [patternError]="slugError"
          [control]="form.controls.slug"
        />
        <sps-select-field label="Ícono" [options]="icons" [control]="form.controls.icon" />
        @if (goal()) {
          <label class="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              class="size-5 accent-primary"
              [formControl]="form.controls.active"
            />
            Activo: se puede usar y se ve en la tienda
          </label>
        }
        <spa-problem-alert
          class="block empty:hidden"
          [problem]="saving.problem()"
          (reload)="saved.emit('')"
        />
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="btn btn-secondary" (click)="closed.emit()">Cancelar</button>
          <button class="btn btn-primary" [disabled]="saving.pending()">Guardar objetivo</button>
        </div>
      </form>
    </sps-modal>
  `,
})
export class GoalDialog implements OnInit {
  /** Sin objetivo, crea uno nuevo. */
  readonly goal = input.required<WellnessGoal | null>();
  readonly closed = output<void>();
  readonly saved = output<string>();

  protected readonly icons = GOAL_ICONS;
  protected readonly slugError = SLUG_ERROR;
  protected readonly saving = new Submission();
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [requiredText, Validators.maxLength(80)]],
    slug: ['', SLUG_VALIDATORS],
    icon: ['', Validators.required],
    active: [true],
  });
  private readonly api = inject(CatalogApi);

  constructor() {
    suggestSlug(this.form.controls.name, this.form.controls.slug);
  }

  ngOnInit(): void {
    const goal = this.goal();
    if (goal) {
      const { name, slug, icon, active } = goal;
      this.form.setValue({ name, slug, icon, active });
      this.form.controls.slug.markAsDirty();
    }
  }

  protected async save(event: Event): Promise<void> {
    await this.saving.submit(event, this.form, async () => {
      const { active, ...body } = this.form.getRawValue();
      const goal = this.goal();
      if (goal) {
        await this.api.updateGoal(goal, { ...body, active });
      } else {
        await this.api.createGoal(body);
      }
      this.saved.emit(goal ? 'Objetivo guardado.' : 'Objetivo creado.');
    });
  }
}
