import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Session } from '../../core/session';
import { TextsPage } from './texts-page';

const TEXTS = '/api/v1/admin/settings/texts';

describe('Textos de la tienda', () => {
  it('ordena, añade y quita pasos y preguntas, y no guarda textos vacíos', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Session, useValue: { has: () => true } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(TextsPage);
    const element = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const press = async (name: string) => {
      [...element.querySelectorAll('button')]
        .find(
          (button) => (button.getAttribute('aria-label') ?? button.textContent!.trim()) === name,
        )!
        .click();
      await settle();
    };
    const submit = () =>
      element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
    const saved = {
      heroTitle: 'Título',
      heroText: 'Texto',
      buyIntro: 'Así',
      steps: [
        { title: 'Uno', text: 'a' },
        { title: 'Dos', text: 'b' },
      ],
      questions: [{ title: '¿Y?', text: 'Sí' }],
      version: 4,
    };
    http.expectOne(TEXTS).flush(saved);
    await settle();
    expect(fixture.componentInstance.hasChanges()).toBe(false);

    await press('Subir paso 2');
    await press('Quitar pregunta 1');
    await press('Añadir paso');
    submit();
    http.expectNone({ method: 'PUT', url: TEXTS });
    await press('Quitar paso 3');
    submit();
    const request = http.expectOne({ method: 'PUT', url: TEXTS });
    expect(request.request.body).toEqual({
      ...saved,
      steps: [saved.steps[1], saved.steps[0]],
      questions: [],
    });
    request.flush({ ...request.request.body, version: 5 });
    await settle();
    expect(element.textContent).toContain('Textos guardados');
    expect(fixture.componentInstance.hasChanges()).toBe(false);
  });
});
