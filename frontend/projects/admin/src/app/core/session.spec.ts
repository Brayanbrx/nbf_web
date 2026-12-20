import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { accessInterceptor } from './access.interceptor';
import { passwordChangeGuard, permissionGuard, sessionGuard } from './guards';
import { Profile, Session } from './session';

@Component({ template: '' })
class Blank {}

const PROFILE: Profile = {
  id: '1',
  username: 'ana',
  fullName: 'Ana',
  email: 'ana@saludplena.test',
  roleName: 'Ventas',
  protectedRole: false,
  mustChangePassword: false,
  permissions: ['users.read'],
};

describe('Sesión, guardas e interceptor', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([accessInterceptor])),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'iniciar-sesion', component: Blank },
          { path: 'cambiar-contrasena', component: Blank, canActivate: [passwordChangeGuard] },
          {
            path: '',
            canActivate: [sessionGuard],
            children: [
              { path: 'usuarios', component: Blank, canActivate: [permissionGuard('users.read')] },
              { path: 'roles', component: Blank, canActivate: [permissionGuard('roles.read')] },
              { path: 'sin-acceso', component: Blank },
            ],
          },
        ]),
      ],
    });
    return {
      http: TestBed.inject(HttpTestingController),
      router: TestBed.inject(Router),
      session: TestBed.inject(Session),
    };
  }

  async function visit(url: string, respond: (http: HttpTestingController) => void) {
    const context = setup();
    const harness = await RouterTestingHarness.create();
    const navigation = harness.navigateByUrl(url).catch(() => null);
    // La guarda es asíncrona: la petición del perfil sale un poco después.
    await vi.waitFor(() => respond(context.http));
    await navigation;
    return { ...context, harness };
  }

  it('sin sesión lleva al acceso y recuerda a dónde iba', async () => {
    const { router } = await visit('/usuarios', (http) =>
      http
        .expectOne('/api/v1/auth/me')
        .flush({ code: 'UNAUTHENTICATED' }, { status: 401, statusText: '' }),
    );
    expect(router.url).toBe('/iniciar-sesion?volver=%2Fusuarios');
  });

  it('con contraseña temporal solo deja cambiarla', async () => {
    const { router } = await visit('/usuarios', (http) =>
      http
        .expectOne('/api/v1/auth/me')
        .flush({ ...PROFILE, mustChangePassword: true, permissions: [] }),
    );
    expect(router.url).toBe('/cambiar-contrasena');
  });

  it('abre solo las rutas con permiso', async () => {
    const { router, harness } = await visit('/usuarios', (http) =>
      http.expectOne('/api/v1/auth/me').flush(PROFILE),
    );
    expect(router.url).toBe('/usuarios');
    await harness.navigateByUrl('/roles');
    expect(router.url).toBe('/sin-acceso');
  });

  it('una sesión revocada vuelve al acceso en la siguiente petición', async () => {
    const { http, router, session } = await visit('/usuarios', (h) =>
      h.expectOne('/api/v1/auth/me').flush(PROFILE),
    );
    const pending = session.changePassword('x', 'y').catch(() => null);
    http
      .expectOne('/api/v1/auth/password')
      .flush({ code: 'UNAUTHENTICATED' }, { status: 401, statusText: '' });
    await pending;
    await vi.waitFor(() => expect(router.url).toBe('/iniciar-sesion?volver=%2Fusuarios'));
    expect(session.profile()).toBeNull();
  });

  it('un permiso retirado con la sesión abierta actualiza el menú', async () => {
    const { http, session } = await visit('/usuarios', (h) =>
      h.expectOne('/api/v1/auth/me').flush(PROFILE),
    );
    expect(session.has('users.read')).toBe(true);
    const pending = session.changePassword('x', 'y').catch(() => null);
    http
      .expectOne('/api/v1/auth/password')
      .flush({ code: 'FORBIDDEN' }, { status: 403, statusText: '' });
    http.expectOne('/api/v1/auth/me').flush({ ...PROFILE, permissions: [] });
    await pending;
    await vi.waitFor(() => expect(session.has('users.read')).toBe(false));
  });
});
