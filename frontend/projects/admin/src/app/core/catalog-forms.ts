import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ValidatorFn, Validators } from '@angular/forms';
import { requiredText } from 'shared';

/** Las mismas reglas que la API (Slug). */
export const SLUG_VALIDATORS: ValidatorFn[] = [
  requiredText,
  Validators.minLength(2),
  Validators.maxLength(80),
  Validators.pattern(/^[a-z0-9]+(-[a-z0-9]+)*$/),
];
export const SLUG_ERROR = 'Usa solo letras minúsculas sin tilde, números y guiones.';

/** El código se guarda en mayúsculas. */
export const SKU_VALIDATORS: ValidatorFn[] = [
  requiredText,
  Validators.maxLength(40),
  Validators.pattern(/^\s*[A-Za-z0-9][A-Za-z0-9._/-]*\s*$/),
];
export const SKU_ERROR = 'Usa letras sin tilde, números, puntos, guiones o barras.';

/** Tipo de cambio: acepta coma o punto, hasta 4 decimales y mayor que cero. */
export const RATE_VALIDATORS: ValidatorFn[] = [
  requiredText,
  Validators.pattern(/^(?!0+([.,]0+)?$)\d{1,4}([.,]\d{1,4})?$/),
];
export const RATE_ERROR = 'Escribe un número mayor que 0, con 4 decimales como máximo.';

export const toApiRate = (text: string) => text.trim().replace(',', '.');

/** «9.8000» → «9,80»: al menos dos decimales, sin ceros de relleno y sin pasar por coma flotante. */
export function formatRate(rate: string): string {
  const [whole, decimals = ''] = rate.split('.');
  return `${whole},${decimals.replace(/0+$/, '').padEnd(2, '0')}`;
}

export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 80)
    .replace(/^-+|-+$/g, '');
}

/** Propone la dirección a partir del nombre hasta que alguien la edite a mano. */
export function suggestSlug(name: FormControl<string>, slug: FormControl<string>): void {
  name.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
    if (slug.pristine) {
      slug.setValue(slugify(value));
    }
  });
}

/** Copia de la lista con el elemento desplazado una posición. */
export function moved<T>(list: readonly T[], index: number, step: -1 | 1): T[] {
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(index + step, 0, item);
  return copy;
}

/** Número entero dentro de un rango. */
export const whole =
  (min: number, max: number): ValidatorFn =>
  ({ value }) =>
    /^\s*\d{1,4}\s*$/.test(value) && Number(value) >= min && Number(value) <= max
      ? null
      : { pattern: true };
