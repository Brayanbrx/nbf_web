import { FetchBackend, HttpEvent, HttpRequest } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

const TIMEOUT_MS = 8_000;

/**
 * Durante el SSR, la API se consulta por la red interna de Docker, sin pasar por el gateway. El cambio se
 * hace aquí, en el último paso, para que el servidor y el navegador usen la misma clave en la caché de
 * transferencia y el navegador no repita las consultas. Nunca se reenvían cookies ni tokens del visitante.
 */
@Injectable()
export class InternalApiBackend extends FetchBackend {
  private readonly origin = process.env['API_INTERNAL_URL'] ?? 'http://backend:8080';

  override handle(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
    const { pathname, search } = new URL(request.url, this.origin);
    return super.handle(
      request.clone({ url: this.origin + pathname + search, timeout: TIMEOUT_MS }),
    );
  }
}
