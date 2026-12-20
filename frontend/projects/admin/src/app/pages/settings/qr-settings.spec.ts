import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Session } from '../../core/session';
import { QrSettings } from './qr-settings';

const QR = '/api/v1/admin/settings/qr';

describe('QR de cobro', () => {
  it('pide la imagen una sola vez y, para cambiarla, la contraseña', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Session, useValue: { has: () => true } },
      ],
    });
    URL.createObjectURL = () => 'blob:qr';
    URL.revokeObjectURL = () => undefined;
    HTMLDialogElement.prototype.showModal ??= () => undefined;
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(QrSettings);
    const element = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('settings', {
      values: {},
      qrImageId: 'viejo',
      ordersWithOldQr: ['SP-AAAAA'],
      version: 3,
    });
    fixture.detectChanges();
    http.expectOne(QR).flush(new Blob(['png']));
    await fixture.whenStable();
    fixture.detectChanges();
    http.expectNone(QR);
    expect(element.querySelector('img')!.src).toBe('blob:qr');
    expect(element.textContent).toContain('SP-AAAAA');

    const input = element.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'qr.png')] });
    input.dispatchEvent(new Event('change'));
    http.expectOne('/api/v1/admin/media').flush({ id: 'nuevo' });
    await fixture.whenStable();
    fixture.detectChanges();
    const form = element.querySelector('form')!;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    http.expectNone(QR);
    const password = element.querySelector<HTMLInputElement>('input[type=password]')!;
    password.value = 'secreta';
    password.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    const request = http.expectOne(QR);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      imageId: 'nuevo',
      currentPassword: 'secreta',
      version: 3,
    });
  });
});
