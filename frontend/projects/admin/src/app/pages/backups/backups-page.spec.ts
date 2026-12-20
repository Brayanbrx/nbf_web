import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Session } from '../../core/session';
import { BackupsPage } from './backups-page';

const BACKUPS = '/api/v1/admin/backups';
const backup = {
  id: 'b1',
  origin: 'SCHEDULED',
  status: 'READY',
  requestedBy: null,
  requestedAt: '2027-01-05T06:30:00Z',
  sizeBytes: 2698820,
  fileName: 'saludplena-20270105-063000-1234abcd.zip',
  schemaVersion: 13,
  checksum: 'a'.repeat(64),
  notice: null,
  copiedAt: null,
};
const overview = (items: object[], extra: object = {}) => ({
  backups: { items, page: 0, size: 20, total: items.length },
  workerOnline: true,
  newestId: 'b9',
  restoreRequest: null,
  ...extra,
});
const schedule = {
  dailyEnabled: true,
  dailyAt: '02:30:00',
  keepDaily: 7,
  keepWeekly: 4,
  keepDays: 30,
  version: 3,
};

describe('Respaldos', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    HTMLDialogElement.prototype.showModal ??= () => undefined;
  });

  function open(protectedRole: boolean, ...permissions: string[]) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: Session,
          useValue: {
            profile: () => ({ protectedRole }),
            has: (p: string) => permissions.includes(p),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(BackupsPage);
    fixture.detectChanges();
    http.expectOne(`${BACKUPS}/schedule`).flush(schedule);
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }
  const list = (body: object) => http.expectOne((r) => r.url === BACKUPS).flush(body);
  const button = (root: HTMLElement, text: string) =>
    [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === text);

  it('muestra lo guardado y solo las acciones permitidas', async () => {
    const { fixture, root } = open(false, 'backups.read', 'backups.restore');
    list(overview([backup]));
    await fixture.whenStable();
    expect(root.textContent).toContain('2,6 MB');
    expect(root.textContent).toContain('Solo en el servidor');
    expect(button(root, 'Crear respaldo')).toBeUndefined();
    expect(root.querySelector('a[download]')).toBeNull();
    expect(root.textContent).not.toContain(backup.fileName);
    // El permiso no basta: solo restaura un administrador del sistema.
    expect(button(root, 'Restaurar')).toBeUndefined();
    expect(button(root, 'Guardar horario')).toBeUndefined();
    expect(root.querySelector<HTMLInputElement>('input[type=time]')!.value).toBe('02:30');
  });

  it('identifica el ZIP y explica cómo trasladarlo sin mezclar datos', async () => {
    const { fixture, root } = open(false, 'backups.read', 'backups.download');
    list(overview([backup]));
    await fixture.whenStable();
    expect(root.textContent).toContain(backup.fileName);
    expect(root.textContent).toContain('Versión de la base de datos 13');
    expect(root.textContent).toContain(backup.checksum);
    expect(root.textContent).toContain('Restaurar reemplaza los datos');
    expect(root.querySelector('a[download]')?.getAttribute('href')).toBe(BACKUPS + '/b1/download');
  });

  it('avisa si el servicio de respaldos no responde', async () => {
    const { fixture, root } = open(true, 'backups.read');
    list(overview([], { workerOnline: false }));
    await fixture.whenStable();
    expect(root.textContent).toContain('no responde');
  });

  it('crear uno lo deja en curso y no permite pedir otro', async () => {
    const { fixture, root } = open(true, 'backups.read', 'backups.create');
    list(overview([]));
    await fixture.whenStable();
    button(root, 'Crear respaldo')!.click();
    await vi.waitFor(() => http.expectOne({ method: 'POST', url: BACKUPS }).flush({}));
    await vi.waitFor(() =>
      list(overview([{ ...backup, origin: 'MANUAL', status: 'RUNNING', sizeBytes: null }])),
    );
    await fixture.whenStable();
    expect(button(root, 'Creando respaldo…')!.disabled).toBe(true);
  });

  it('eliminar pide confirmación y no se ofrece en el más nuevo', async () => {
    const { fixture, root } = open(true, 'backups.read', 'backups.delete');
    list(overview([{ ...backup, id: 'b9' }, backup]));
    await fixture.whenStable();
    const offered = [...root.querySelectorAll('li button')];
    expect(offered.map((b) => b.textContent!.trim())).toEqual(['Eliminar']);
    (offered[0] as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(root.textContent).toContain('No tiene copia externa');
    http.expectNone({ method: 'DELETE' });
    button(root, 'Eliminar respaldo')!.click();
    http.expectOne({ method: 'DELETE', url: `${BACKUPS}/b1` }).flush(null);
    await vi.waitFor(() =>
      list(
        overview([
          { ...backup, id: 'b9' },
          { ...backup, status: 'DELETING' },
        ]),
      ),
    );
    await fixture.whenStable();
    expect(root.textContent).toContain('Eliminando…');
    expect(button(root, 'Eliminar')).toBeUndefined();
  });

  it('no ofrece eliminar sin permiso ni el que se pidió restaurar', async () => {
    const restoreRequest = { id: 'r1', backupId: 'b1', requestedBy: 'admin' };
    const { fixture, root } = open(true, 'backups.read', 'backups.delete');
    list(overview([backup], { restoreRequest }));
    await fixture.whenStable();
    expect(button(root, 'Eliminar')).toBeUndefined();
    TestBed.resetTestingModule();
    const other = open(true, 'backups.read', 'backups.restore');
    list(overview([backup]));
    await other.fixture.whenStable();
    expect(button(other.root, 'Restaurar')).toBeDefined();
    expect(button(other.root, 'Eliminar')).toBeUndefined();
  });

  it('restaurar pide la contraseña y se puede cancelar', async () => {
    const { fixture, root } = open(true, 'backups.read', 'backups.restore');
    list(overview([backup]));
    await fixture.whenStable();
    button(root, 'Restaurar')!.click();
    await fixture.whenStable();
    button(root, 'Pedir restauración')!.click();
    await fixture.whenStable();
    http.expectNone(`${BACKUPS}/b1/restore-requests`);
    const password = root.querySelector<HTMLInputElement>('input[type=password]')!;
    password.value = 'mi clave';
    password.dispatchEvent(new Event('input'));
    button(root, 'Pedir restauración')!.click();
    const request = http.expectOne(`${BACKUPS}/b1/restore-requests`);
    expect(request.request.body).toEqual({ currentPassword: 'mi clave' });
    request.flush({});
    await vi.waitFor(() =>
      list(
        overview([backup], {
          restoreRequest: {
            id: 'r1',
            backupId: 'b1',
            fileName: 'x.zip',
            backupDate: backup.requestedAt,
            requestedBy: 'admin',
            requestedAt: backup.requestedAt,
          },
        }),
      ),
    );
    await fixture.whenStable();
    expect(root.textContent).toContain('Todavía no cambió nada');
    expect(button(root, 'Restaurar')).toBeUndefined();
    button(root, 'Cancelar restauración')!.click();
    http.expectOne({ method: 'DELETE', url: `${BACKUPS}/restore-requests/r1` }).flush(null);
  });
});
