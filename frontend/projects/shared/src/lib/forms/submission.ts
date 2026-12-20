import { signal } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { Problem, toProblem } from '../problem';

/**
 * Envío de un formulario o una acción: evita el doble envío, reparte los errores de la API entre los
 * campos y deja el resto en {@link problem}.
 */
export class Submission {
  private readonly _pending = signal(false);
  private readonly _problem = signal<Problem | null>(null);

  readonly pending = this._pending.asReadonly();
  readonly problem = this._problem.asReadonly();

  /** Valida, envía y devuelve si terminó bien. Con errores, lleva el foco al primer campo no válido. */
  async submit(event: Event, form: FormGroup, action: () => Promise<unknown>): Promise<boolean> {
    const element = event.target as HTMLElement | null;
    if (this._pending()) {
      return false;
    }
    form.markAllAsTouched();
    if (form.invalid) {
      this._problem.set(null);
      focusFirstError(element);
      return false;
    }
    const done = await this.run(action);
    const problem = this._problem();
    if (problem) {
      const unassigned = problem.fieldErrors.filter(({ field, message }) => {
        // La API nombra los elementos de una lista como «sections[0].title».
        const control = form.get(field.replace(/\[(\d+)\]/g, '.$1'));
        control?.setErrors({ server: message });
        control?.markAsTouched();
        return !control;
      });
      if (problem.fieldErrors.length && !unassigned.length) {
        this._problem.set(null);
      }
      focusFirstError(element);
    }
    return done;
  }

  async run(action: () => Promise<unknown>): Promise<boolean> {
    if (this._pending()) {
      return false;
    }
    this._pending.set(true);
    this._problem.set(null);
    try {
      await action();
      return true;
    } catch (error) {
      this._problem.set(toProblem(error));
      return false;
    } finally {
      this._pending.set(false);
    }
  }

  clear(): void {
    this._problem.set(null);
  }
}

function focusFirstError(form: HTMLElement | null): void {
  // Después de que Angular pinte aria-invalid.
  setTimeout(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}
