import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Session } from '../../core/session';
import { ImportPage } from './import-page';
import { PhotoImportPage } from './photo-import-page';

const IMPORTS = '/api/v1/admin/imports';
const summary = {
  id: 'j1',
  status: 'PREVIEW',
  expiresAt: '2026-12-20T00:00:00Z',
  creates: 1,
  updates: 2,
  unchanged: 0,
  errors: 0,
  applied: 0,
  failed: 0,
  pending: 3,
};
const page = { items: [], page: 0, size: 20, total: 0 };
const unmatched = {
  number: 1,
  fileName: 'X.jpg',
  productId: null,
  productName: null,
  action: 'ERROR',
  reason: 'Sin código.',
  result: null,
  failure: null,
};
const photos = {
  id: 'j1',
  status: 'PREVIEW',
  ready: 1,
  errors: 1,
  applied: 0,
  failed: 0,
  pending: 1,
  files: [
    unmatched,
    { ...unmatched, number: 2, productId: 'p1', productName: 'Alga', action: 'ADD', reason: 'Ok' },
  ],
};

describe('Importaciones', () => {
  let http: HttpTestingController;

  function open<T>(component: Type<T>, ...permissions: string[]) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: Session,
          useValue: { has: (...all: string[]) => all.every((p) => permissions.includes(p)) },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(component);
    fixture.componentRef.setInput('job', 'j1');
    fixture.detectChanges();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }
  const answer = (path: string, body: object) =>
    vi.waitFor(() => http.expectOne((r) => r.url === IMPORTS + path).flush(body));
  const button = (root: HTMLElement, text: string) =>
    [...root.querySelectorAll('button')].find((b) => b.textContent.includes(text));

  it('repite la confirmación hasta guardar todas las filas y muestra el resultado', async () => {
    const { fixture, root } = open(ImportPage, 'catalog.import.confirm');
    await answer('/j1', { summary, rows: page });
    await fixture.whenStable();
    button(root, 'Guardar 3 productos')!.click();
    await answer('/j1/confirm', { ...summary, status: 'APPLYING', applied: 2, pending: 1 });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.textContent).toContain('Guardados 2 de 3');
    });
    const done = { ...summary, status: 'DONE', applied: 2, failed: 1, pending: 0 };
    await answer('/j1/confirm', done);
    await answer('/j1', { summary: done, rows: page });
    await fixture.whenStable();
    expect(root.textContent).toContain('Se guardaron 2 productos.');
    expect(root.textContent).toContain('1 fila no se pudo guardar');
    expect(root.textContent).toContain('Descargar errores');
    expect(button(root, 'Guardar')).toBeUndefined();
    http.verify();
  });

  it('sin permiso para confirmar solo se puede revisar', async () => {
    const { fixture, root } = open(ImportPage);
    await answer('/j1', { summary, rows: page });
    await fixture.whenStable();
    expect(root.textContent).toContain('El catálogo sigue sin cambios');
    expect(button(root, 'Guardar')).toBeUndefined();
  });

  it('si la conexión falla a medias, ofrece continuar', async () => {
    const { fixture, root } = open(ImportPage, 'catalog.import.confirm');
    await answer('/j1', { summary, rows: page });
    await fixture.whenStable();
    button(root, 'Guardar 3 productos')!.click();
    await vi.waitFor(() =>
      http.expectOne(`${IMPORTS}/j1/confirm`).flush('', { status: 503, statusText: 'No' }),
    );
    await answer('/j1', { summary: { ...summary, status: 'APPLYING', pending: 1 }, rows: page });
    await fixture.whenStable();
    expect(root.querySelector('[role="alert"]')).not.toBeNull();
    expect(button(root, 'Continuar')).toBeDefined();
  });

  it('las fotos sin producto se explican y las demás se guardan', async () => {
    const { fixture, root } = open(
      PhotoImportPage,
      'catalog.import.confirm',
      'products.update',
      'media.upload',
    );
    http
      .expectOne('/api/v1/admin/products/options')
      .flush({ brands: [], categories: [], goals: [] });
    await answer('/photos/j1', photos);
    await fixture.whenStable();
    expect(root.textContent).toContain('1 de 2 fotos tienen su producto');
    expect(root.textContent).toContain('Sin código.');
    button(root, 'Guardar 1 foto')!.click();
    await answer('/photos/j1/confirm', { ...photos, status: 'DONE', applied: 1, pending: 0 });
    await fixture.whenStable();
    expect(root.textContent).toContain('Se guardó 1 foto.');
    http.verify();
  });
});
