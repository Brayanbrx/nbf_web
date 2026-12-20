import {
  HttpClient,
  provideHttpClient,
  withInterceptors,
  withNoXsrfProtection,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CSRF_URL, csrfInterceptor } from './csrf.interceptor';

describe('csrfInterceptor', () => {
  const CSRF = '/api/v1/auth/csrf';

  function setup(cookie: string) {
    const document = { cookie };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withNoXsrfProtection(), withInterceptors([csrfInterceptor])),
        provideHttpClientTesting(),
        { provide: CSRF_URL, useValue: CSRF },
        { provide: DOCUMENT, useValue: document },
      ],
    });
    return {
      document,
      client: TestBed.inject(HttpClient),
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('copia la cookie en la cabecera de las mutaciones', () => {
    const { client, http } = setup('otra=1; XSRF-TOKEN=abc');
    client.post('/api/v1/x', {}).subscribe();
    expect(http.expectOne('/api/v1/x').request.headers.get('X-XSRF-TOKEN')).toBe('abc');
    http.verify();
  });

  it('no toca las lecturas ni envía el token a otros orígenes', () => {
    const { client, http } = setup('XSRF-TOKEN=abc');
    client.get('/api/v1/x').subscribe();
    client.post('https://otro.example/api/v1/x', {}).subscribe();
    expect(http.expectOne('/api/v1/x').request.headers.has('X-XSRF-TOKEN')).toBe(false);
    expect(
      http.expectOne('https://otro.example/api/v1/x').request.headers.has('X-XSRF-TOKEN'),
    ).toBe(false);
  });

  it('pide la cookie antes de la primera mutación', () => {
    const { document, client, http } = setup('');
    client.post('/api/v1/x', {}).subscribe();
    document.cookie = 'XSRF-TOKEN=nuevo';
    http.expectOne(CSRF).flush(null, { status: 204, statusText: 'No Content' });
    expect(http.expectOne('/api/v1/x').request.headers.get('X-XSRF-TOKEN')).toBe('nuevo');
  });

  it('espera a que el navegador muestre la cookie recién recibida', async () => {
    const { document, client, http } = setup('');
    client.post('/api/v1/x', {}).subscribe();
    http.expectOne(CSRF).flush(null, { status: 204, statusText: 'No Content' });
    http.expectNone('/api/v1/x');
    document.cookie = 'XSRF-TOKEN=tardio';
    const request = await vi.waitFor(() => http.expectOne('/api/v1/x'));
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('tardio');
  });

  it('renueva el token rechazado y reintenta una sola vez', () => {
    const { document, client, http } = setup('XSRF-TOKEN=viejo');
    const rejected = { status: 403, statusText: 'Forbidden' };
    let failure: unknown;
    client.post('/api/v1/x', {}).subscribe({ error: (e: unknown) => (failure = e) });
    http.expectOne('/api/v1/x').flush({ code: 'CSRF_INVALID' }, rejected);
    document.cookie = 'XSRF-TOKEN=nuevo';
    http.expectOne(CSRF).flush(null, { status: 204, statusText: 'No Content' });
    const retry = http.expectOne('/api/v1/x');
    expect(retry.request.headers.get('X-XSRF-TOKEN')).toBe('nuevo');
    retry.flush({ code: 'CSRF_INVALID' }, rejected);
    expect(failure).toBeDefined();
    http.verify();
  });
});
