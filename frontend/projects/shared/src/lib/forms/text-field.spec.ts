import { TestBed } from '@angular/core/testing';
import { FormControl, Validators } from '@angular/forms';
import { TextField } from './text-field';

describe('TextField', () => {
  async function setup(type: 'text' | 'password' = 'text') {
    const control = new FormControl('', { nonNullable: true, validators: Validators.required });
    const fixture = TestBed.createComponent(TextField);
    fixture.componentRef.setInput('control', control);
    fixture.componentRef.setInput('label', 'Contraseña');
    fixture.componentRef.setInput('type', type);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, control, el, input: el.querySelector('input')! };
  }

  it('asocia etiqueta y error, y solo muestra el error tras tocar el campo', async () => {
    const { fixture, control, el, input } = await setup();
    expect(el.querySelector('label')!.htmlFor).toBe(input.id);
    expect(input.getAttribute('aria-invalid')).toBeNull();

    control.markAsTouched();
    await fixture.whenStable();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const help = el.querySelector('#' + input.getAttribute('aria-describedby'));
    expect(help?.textContent).toContain('Completa este campo.');

    control.setErrors({ server: 'Ya está en uso.' });
    await fixture.whenStable();
    expect(el.textContent).toContain('Ya está en uso.');
  });

  it('permite ver la contraseña', async () => {
    const { fixture, el, input } = await setup('password');
    const toggle = el.querySelector('button')!;
    expect(input.type).toBe('password');
    toggle.click();
    await fixture.whenStable();
    expect(input.type).toBe('text');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
  });
});
