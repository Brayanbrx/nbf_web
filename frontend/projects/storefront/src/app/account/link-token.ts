import { Location } from '@angular/common';
import { inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

/**
 * Token del enlace del correo (`#token=...`). Se quita de la barra de direcciones al leerlo, para que no
 * quede en el historial ni en una captura de pantalla.
 */
export function takeLinkToken(): string | null {
  const route = inject(ActivatedRoute);
  const location = inject(Location);
  const token = new URLSearchParams(route.snapshot.fragment ?? '').get('token');
  if (token) {
    location.replaceState('/' + route.snapshot.url.join('/'));
  }
  return token;
}
