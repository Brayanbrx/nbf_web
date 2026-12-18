import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_BASE_URL } from './api-base-url';
import { SystemStatusService } from './system-status.service';

describe('SystemStatusService', () => {
  function setup(baseUrl?: string) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        ...(baseUrl === undefined ? [] : [{ provide: API_BASE_URL, useValue: baseUrl }]),
      ],
    });
    return {
      service: TestBed.inject(SystemStatusService),
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('usa una ruta relativa en el navegador (mismo origen)', () => {
    const { service, http } = setup();
    let status = '';
    service.health().subscribe((h) => (status = h.status));
    http.expectOne('/api/v1/public/system/health').flush({ status: 'UP' });
    expect(status).toBe('UP');
    http.verify();
  });

  it('usa la URL interna del backend durante el SSR', () => {
    const { service, http } = setup('http://backend:8080');
    service.health().subscribe();
    http.expectOne('http://backend:8080/api/v1/public/system/health').flush({ status: 'UP' });
    http.verify();
  });
});
