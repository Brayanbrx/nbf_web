import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface SystemHealth {
  status: 'UP' | string;
}

/** Estado técnico público de la API (no sensible). */
@Injectable({ providedIn: 'root' })
export class SystemStatusService {
  private readonly http = inject(HttpClient);

  health(): Observable<SystemHealth> {
    return this.http.get<SystemHealth>('/api/v1/public/system/health');
  }
}
