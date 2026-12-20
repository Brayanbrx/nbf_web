import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SystemStatusService } from './system-status.service';

describe('SystemStatusService', () => {
  it('consulta la API con una ruta relativa: el servidor la resuelve por la red interna', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    let status = '';
    TestBed.inject(SystemStatusService)
      .health()
      .subscribe((h) => (status = h.status));
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/public/system/health').flush({ status: 'UP' });
    expect(status).toBe('UP');
    http.verify();
  });
});
