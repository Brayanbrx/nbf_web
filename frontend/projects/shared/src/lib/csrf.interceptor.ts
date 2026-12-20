import {
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { DOCUMENT, InjectionToken, inject } from '@angular/core';
import {
  catchError,
  defer,
  filter,
  last,
  of,
  switchMap,
  take,
  takeWhile,
  throwError,
  timer,
} from 'rxjs';

/** Endpoint que entrega la cookie XSRF-TOKEN; cada aplicación indica el suyo. */
export const CSRF_URL = new InjectionToken<string>('CSRF_URL');

/** Espera máxima a que la cookie recién recibida sea visible para JavaScript. */
const POLL_MS = 20;
const MAX_POLLS = 50;

const MUTATIONS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Copia la cookie XSRF-TOKEN en la cabecera X-XSRF-TOKEN de cada mutación a la API propia. Si la cookie
 * falta, la pide antes; si el servidor rechaza el token, lo renueva y repite una sola vez (la petición
 * rechazada no llegó a ejecutarse). Sustituye a la protección integrada de HttpClient, que no hace esto.
 */
export const csrfInterceptor: HttpInterceptorFn = (req, next) => {
  if (!MUTATIONS.has(req.method) || !req.url.startsWith('/api/')) {
    return next(req);
  }
  const document = inject(DOCUMENT);
  const csrfUrl = inject(CSRF_URL);

  const send = () =>
    defer(() => {
      const token = readToken(document.cookie);
      return next(token ? req.clone({ setHeaders: { 'X-XSRF-TOKEN': token } }) : req);
    });
  // WebKit ya envía la cookie nueva, pero tarda unos milisegundos en mostrarla en document.cookie.
  const cookieVisible = () =>
    readToken(document.cookie)
      ? of(0)
      : timer(POLL_MS, POLL_MS).pipe(
          take(MAX_POLLS),
          takeWhile(() => !readToken(document.cookie), true),
          last(),
        );
  const renewAndSend = () =>
    next(new HttpRequest('GET', csrfUrl)).pipe(
      filter((event) => event instanceof HttpResponse),
      switchMap(cookieVisible),
      switchMap(send),
    );

  if (!readToken(document.cookie)) {
    return renewAndSend();
  }
  return send().pipe(
    catchError((error: unknown) =>
      error instanceof HttpErrorResponse &&
      error.status === 403 &&
      error.error?.code === 'CSRF_INVALID'
        ? renewAndSend()
        : throwError(() => error),
    ),
  );
};

function readToken(cookies: string): string | null {
  const match = /(?:^|;\s*)XSRF-TOKEN=([^;]+)/.exec(cookies);
  return match ? decodeURIComponent(match[1]) : null;
}
