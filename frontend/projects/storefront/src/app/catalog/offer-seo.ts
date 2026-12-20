import { Availability } from './catalog-api';

export const SCHEMA_AVAILABILITY: Record<Availability, string> = {
  AVAILABLE: 'https://schema.org/InStock',
  ON_REQUEST: 'https://schema.org/BackOrder',
  OUT_OF_STOCK: 'https://schema.org/OutOfStock',
};

const MAX_DESCRIPTION = 155;

/** Primeras palabras de la descripción, sin cortar ninguna. */
export function summary(text: string | null): string | undefined {
  const line = text?.replace(/\s+/g, ' ').trim();
  if (!line || line.length <= MAX_DESCRIPTION) {
    return line || undefined;
  }
  const cut = line.slice(0, MAX_DESCRIPTION);
  return `${cut.slice(0, cut.lastIndexOf(' ') + 1 || MAX_DESCRIPTION).trimEnd()}…`;
}
