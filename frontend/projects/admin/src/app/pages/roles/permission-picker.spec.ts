import { TestBed } from '@angular/core/testing';
import { Permission } from '../../core/api';
import { Session } from '../../core/session';
import { PermissionPicker } from './permission-picker';

const CATALOG: Permission[] = [
  { code: 'categories.read', module: 'Categorías', description: 'Ver categorías' },
  { code: 'categories.manage', module: 'Categorías', description: 'Crear y editar categorías' },
  { code: 'users.read', module: 'Usuarios', description: 'Ver usuarios del panel' },
];

describe('PermissionPicker', () => {
  async function setup(owned: string[], selected: string[] = []) {
    TestBed.configureTestingModule({
      providers: [{ provide: Session, useValue: { has: (code: string) => owned.includes(code) } }],
    });
    const fixture = TestBed.createComponent(PermissionPicker);
    fixture.componentRef.setInput('catalog', CATALOG);
    fixture.componentRef.setInput('selected', new Set(selected));
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const box = (code: string) => el.querySelector<HTMLInputElement>(`input[value="${code}"]`);
    return { fixture, el, box };
  }

  it('agrupa por módulo y selecciona de a uno o todo el grupo', async () => {
    const { fixture, el, box } = await setup(CATALOG.map((p) => p.code));
    expect(el.querySelectorAll('fieldset')).toHaveLength(2);
    box('users.read')!.click();
    el.querySelector<HTMLButtonElement>('fieldset button')!.click();
    await fixture.whenStable();
    expect([...fixture.componentInstance.selected()].sort()).toEqual([
      'categories.manage',
      'categories.read',
      'users.read',
    ]);
    expect(el.textContent).toContain('3 de 3 seleccionados');
  });

  it('no deja cambiar permisos que el operador no tiene, y los conserva', async () => {
    const { fixture, el, box } = await setup(
      ['categories.read', 'categories.manage'],
      ['users.read'],
    );
    expect(box('users.read')!.disabled).toBe(true);
    expect(box('users.read')!.checked).toBe(true);
    el.querySelector<HTMLButtonElement>('fieldset button')!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.selected().has('users.read')).toBe(true);
  });

  it('busca sin distinguir mayúsculas ni tildes', async () => {
    const { fixture, el, box } = await setup([]);
    const filter = el.querySelector<HTMLInputElement>('input[type="search"]')!;
    filter.value = 'CATEGORIA';
    filter.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(box('categories.read')).not.toBeNull();
    expect(box('users.read')).toBeNull();
  });
});
