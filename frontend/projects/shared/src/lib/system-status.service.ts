import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from './api-base-url';

export interface SystemHealth {
  status: 'UP' | string;
}

/** Estado técnico público de la API (no sensible). */
@Injectable({ providedIn: 'root' })
export class SystemStatusService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  health(): Observable<SystemHealth> {
    return this.http.get<SystemHealth>(`${this.baseUrl}/api/v1/public/system/health`);
  }
}
