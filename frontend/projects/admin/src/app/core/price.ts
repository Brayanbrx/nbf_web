import { ValidatorFn, Validators } from '@angular/forms';
import { formatBs, requiredText } from 'shared';
import { Currency } from './catalog-api';

/** Acepta coma o punto, con 2 decimales como máximo y mayor que cero, igual que la API. */
export const PRICE_PATTERN: ValidatorFn = Validators.pattern(
  /^\s*(?!0+([.,]0+)?\s*$)\d{1,7}([.,]\d{1,2})?\s*$/,
);
export const PRICE_VALIDATORS: ValidatorFn[] = [requiredText, PRICE_PATTERN];
export const PRICE_ERROR =
  'Escribe un precio mayor que 0, con 2 decimales como máximo y sin separador de miles.';

/** Montos: igual que un precio, pero admite cero. */
export const AMOUNT_VALIDATORS: ValidatorFn[] = [
  requiredText,
  Validators.pattern(/^\s*\d{1,7}([.,]\d{1,2})?\s*$/),
];
export const AMOUNT_ERROR =
  'Escribe un monto con 2 decimales como máximo y sin separador de miles.';

export const CURRENCY_SYMBOL: Record<Currency, string> = { BOB: 'Bs', USD: 'US$' };

export const toApiPrice = (text: string) => text.trim().replace(',', '.');

/** Entero con los decimales indicados: «9.8» con 4 → 98000n. */
function scaled(amount: string, decimals: number): bigint {
  const [whole, fraction = ''] = amount.split('.');
  return BigInt(whole + fraction.padEnd(decimals, '0'));
}

export const toCents = (amount: string) => scaled(amount, 2);

/** 123450n → «1234.50» */
export function fromCents(cents: bigint): string {
  const digits = cents.toString().padStart(3, '0');
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/**
 * Adelanta lo que calculará el servidor (precio base × tipo de cambio, HALF_UP a 2 decimales) mientras se
 * escribe. Usa enteros: con coma flotante, algunos céntimos no coincidirían.
 */
export function previewInBs(basePrice: string, exchangeRate: string): string | null {
  const base = toApiPrice(basePrice);
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(base)) {
    return null;
  }
  const cents = (scaled(base, 2) * scaled(exchangeRate, 4) + 5000n) / 10000n;
  return formatBs(fromCents(cents));
}
