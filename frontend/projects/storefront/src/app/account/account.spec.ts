import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { RenderMode } from '@angular/ssr';
import { routes } from '../app.routes';
import { serverRoutes } from '../app.routes.server';
import { flushSite } from '../testing';
import { accountInterceptor } from './account.interceptor';

const ME = '/api/v1/customer/me';
const NO_CONTENT = { status: 204, statusText: 'No Content' };

describe('Cuenta de cliente', () => {
  async function visit(
    url: string,
    session: { name: string; email: string; phone: null } | null | 'none',
  ) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([accountInterceptor])),
        provideHttpClientTesting(),
        provideRouter(routes),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    const navigation = harness.navigateByUrl(url);
    if (session !== 'none') {
      const request = await vi.waitFor(() => http.expectOne(ME));
      if (session) {
        request.flush(session);
      } else {
        request.flush({ code: 'UNAUTHENTICATED' }, { status: 401, statusText: '' });
      }
    }
    await vi.waitFor(() => flushSite(http));
    await navigation;
    // Sin whenStable: «Mi cuenta» deja pendiente la carga de direcciones.
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;
    const type = (label: string, value: string) => {
      const id = [...el.querySelectorAll('label')].find((l) =>
        l.textContent?.trim().startsWith(label),
      )!.htmlFor;
      const input = el.querySelector<HTMLInputElement>('#' + id)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const submit = () =>
      el.querySelector('main form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    const stable = () => harness.fixture.whenStable();
    return { http, el, type, submit, stable, router: TestBed.inject(Router), harness };
  }

  it('el registro responde lo mismo exista o no la cuenta', async () => {
    const { http, el, type, submit, stable } = await visit('/registro', null);
    type('Nombre', 'Ana');
    type('Correo', 'ana@ejemplo.test');
    type('Contraseña', 'una frase bien larga');
    submit();
    http
      .expectOne('/api/v1/customer/auth/register')
      .flush(null, { status: 202, statusText: 'Accepted' });
    await vi.waitFor(async () => {
      await stable();
      expect(el.querySelector('h1')!.textContent).toContain('Revisa tu correo');
    });
    expect(el.textContent).toContain('Si ana@ejemplo.test puede usarse');
  });

  it('el token del enlace sale de la URL y solo se usa al pulsar el botón', async () => {
    const { http, el, router, stable } = await visit('/verificar-correo#token=secreto', 'none');
    expect(TestBed.inject(Location).path(true)).toBe('/verificar-correo');
    http.expectNone('/api/v1/customer/auth/verify-email');
    el.querySelector<HTMLButtonElement>('main button')!.click();
    const request = http.expectOne('/api/v1/customer/auth/verify-email');
    expect(request.request.body).toEqual({ token: 'secreto' });
    request.flush(null, NO_CONTENT);
    await vi.waitFor(async () => {
      await stable();
      expect(el.textContent).toContain('Tu cuenta está activa.');
    });
    expect(router.url).not.toContain('iniciar-sesion');
  });

  it('un enlace sin token lo explica en lugar de fallar', async () => {
    const { el } = await visit('/restablecer-contrasena', 'none');
    expect(el.querySelector('h1')!.textContent).toContain('Este enlace no sirve');
  });

  it('sin verificar el correo, el acceso ofrece reenviar el enlace', async () => {
    const { http, el, type, submit, stable } = await visit('/iniciar-sesion', null);
    type('Correo', 'ana@ejemplo.test');
    type('Contraseña', 'una frase bien larga');
    submit();
    http
      .expectOne('/api/v1/customer/auth/login')
      .flush(
        { code: 'EMAIL_NOT_VERIFIED', detail: 'Confirma tu correo para iniciar sesión.' },
        { status: 403, statusText: '' },
      );
    await vi.waitFor(async () => {
      await stable();
      expect(el.textContent).toContain('Enviar otro enlace');
    });
  });

  it('«Mi cuenta» exige sesión y vuelve al acceso si se cierra en otro equipo', async () => {
    const { http, el, router } = await visit('/mi-cuenta', {
      name: 'Ana',
      email: 'ana@ejemplo.test',
      phone: null,
    });
    expect(el.textContent).toContain('ana@ejemplo.test');
    const addresses = await vi.waitFor(() => http.expectOne('/api/v1/customer/addresses'));
    addresses.flush({ code: 'UNAUTHENTICATED' }, { status: 401, statusText: '' });
    await vi.waitFor(() => expect(router.url).toBe('/iniciar-sesion?volver=%2Fmi-cuenta'));
  });

  it('ninguna ruta de cuenta se renderiza en el servidor ni se guarda en caché', () => {
    const isPublic = new Set([
      '',
      'marcas',
      'marcas/:marca',
      'productos',
      'productos/:producto',
      'combos',
      'combos/:combo',
      'carrito',
      'como-comprar',
      'contacto',
      'legal/:pagina',
      '**',
    ]);
    for (const { path } of routes[0].children!) {
      if (!isPublic.has(path!)) {
        const server = serverRoutes.find((route) => route.path === path);
        expect(server?.renderMode, path).toBe(RenderMode.Client);
        expect(server?.headers?.['Cache-Control'], path).toBe('no-store');
      }
    }
  });
});
