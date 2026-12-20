import { Signal, computed } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { startWith, switchMap } from 'rxjs';

/** Misma política que la API (D-32): de 12 a 128 caracteres, sin reglas de composición. */
export const NEW_PASSWORD_VALIDATORS = [
  Validators.required,
  Validators.minLength(12),
  Validators.maxLength(128),
];
export const NEW_PASSWORD_HINT =
  'Al menos 12 caracteres. Una frase larga es fácil de recordar y difícil de adivinar.';

/** Igual que el patrón de la API: opcional, solo números, espacios y guiones. */
export const PHONE_PATTERN = /^\+?[0-9][0-9 -]{5,18}$/;

/** Obligatorio de verdad: un texto con solo espacios no vale (la API también lo rechaza). */
export const requiredText: ValidatorFn = (control) =>
  typeof control.value === 'string' && control.value.trim() ? null : { required: true };

/** Marca el campo de confirmación cuando no repite la contraseña. Se aplica al grupo. */
export function matchValidator(field: string, confirmation: string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const original = group.get(field);
    const repeated = group.get(confirmation);
    if (!original || !repeated) {
      return null;
    }
    const mismatch = !!repeated.value && original.value !== repeated.value;
    if (mismatch !== repeated.hasError('mismatch')) {
      const others = { ...repeated.errors };
      delete others['mismatch'];
      const errors = mismatch ? { ...others, mismatch: true } : others;
      repeated.setErrors(Object.keys(errors).length ? errors : null, { emitEvent: true });
    }
    return mismatch ? { mismatch: true } : null;
  };
}

/** Mensaje de error visible de un control: solo después de tocarlo o de intentar enviar. */
export function controlError(
  control: Signal<AbstractControl>,
  patternMessage: Signal<string>,
): Signal<string | null> {
  const changes = toSignal(
    toObservable(control).pipe(switchMap((c) => c.events.pipe(startWith(null)))),
    { equal: () => false },
  );
  return computed(() => {
    changes();
    const { touched, errors } = control();
    return touched && errors ? messageFor(errors, patternMessage()) : null;
  });
}

function messageFor(errors: ValidationErrors, patternMessage: string): string {
  if (errors['server']) {
    return errors['server'];
  }
  if (errors['required']) {
    return 'Completa este campo.';
  }
  if (errors['email']) {
    return 'Escribe un correo válido, por ejemplo nombre@correo.com.';
  }
  if (errors['minlength']) {
    return `Usa al menos ${errors['minlength'].requiredLength} caracteres.`;
  }
  if (errors['maxlength']) {
    return `Usa como máximo ${errors['maxlength'].requiredLength} caracteres.`;
  }
  if (errors['mismatch']) {
    return 'Las contraseñas no coinciden.';
  }
  return patternMessage;
}
