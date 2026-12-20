import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { CatalogApi, LegalPage } from '../../catalog/catalog-api';

export type LegalData = { page: LegalPage | null };

/** `null` cuando la API no responde. */
export const legalResolver: ResolveFn<LegalData | null> = async (route) => {
  try {
    return { page: await inject(CatalogApi).page(route.paramMap.get('pagina') ?? '') };
  } catch {
    return null;
  }
};
