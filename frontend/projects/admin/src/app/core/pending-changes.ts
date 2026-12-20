import { CanDeactivateFn } from '@angular/router';

export interface EditsData {
  hasChanges(): boolean;
}

/** Avisa antes de salir de una pantalla con cambios sin guardar. */
export const pendingChangesGuard: CanDeactivateFn<EditsData> = (page) =>
  !page.hasChanges() || confirm('Hay cambios sin guardar. ¿Quieres salir de todos modos?');
