import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { matchValidator, requiredText } from './form-errors';
import { Submission } from './submission';

describe('Submission', () => {
  const event = new Event('submit');

  function apiError(status: number, body: object) {
    return new HttpErrorResponse({ status, error: body });
  }

  it('no envía un formulario no válido y marca los campos', async () => {
    const form = new FormGroup({
      email: new FormControl('', { nonNullable: true, validators: Validators.required }),
    });
    let sent = false;
    expect(await new Submission().submit(event, form, async () => (sent = true))).toBe(false);
    expect(sent).toBe(false);
    expect(form.controls.email.touched).toBe(true);
  });

  it('asigna los errores de la API a su campo y los borra al editar', async () => {
    const form = new FormGroup({ email: new FormControl('a@b.co', { nonNullable: true }) });
    const submission = new Submission();
    const error = apiError(400, {
      code: 'VALIDATION_ERROR',
      detail: 'x',
      fieldErrors: [{ field: 'email', message: 'No vale.' }],
    });
    expect(await submission.submit(event, form, () => Promise.reject(error))).toBe(false);
    expect(form.controls.email.errors).toEqual({ server: 'No vale.' });
    expect(submission.problem()).toBeNull();
    form.controls.email.setValue('c@d.co');
    expect(form.valid).toBe(true);
  });

  it('muestra como mensaje general lo que no pertenece a ningún campo', async () => {
    const form = new FormGroup({});
    const submission = new Submission();
    await submission.submit(event, form, () =>
      Promise.reject(apiError(409, { code: 'EMAIL_TAKEN', detail: 'Ya existe.' })),
    );
    expect(submission.problem()).toMatchObject({ code: 'EMAIL_TAKEN', detail: 'Ya existe.' });
    expect(submission.pending()).toBe(false);
  });

  it('ignora un segundo envío mientras el primero sigue en curso', async () => {
    const submission = new Submission();
    let calls = 0;
    let finish = () => {};
    const first = submission.run(
      () => new Promise<void>((resolve) => (calls++, (finish = resolve))),
    );
    expect(await submission.run(async () => calls++)).toBe(false);
    finish();
    expect(await first).toBe(true);
    expect(calls).toBe(1);
  });
});

describe('validadores', () => {
  it('matchValidator marca la confirmación y la limpia al corregir cualquiera de las dos', () => {
    const form = new FormGroup(
      {
        a: new FormControl('uno', { nonNullable: true }),
        b: new FormControl('dos', { nonNullable: true }),
      },
      matchValidator('a', 'b'),
    );
    expect(form.controls.b.hasError('mismatch')).toBe(true);
    form.controls.a.setValue('dos');
    expect(form.controls.b.errors).toBeNull();
    expect(form.valid).toBe(true);
  });

  it('requiredText no acepta solo espacios', () => {
    expect(requiredText(new FormControl('   '))).toEqual({ required: true });
    expect(requiredText(new FormControl(' a '))).toBeNull();
  });
});
