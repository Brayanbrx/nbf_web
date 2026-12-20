import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Profile {
  id: string;
  username: string;
  fullName: string;
  email: string;
  roleName: string;
  /** Rol de administrador del sistema. */
  protectedRole: boolean;
  mustChangePassword: boolean;
  permissions: string[];
}

const AUTH = '/api/v1/auth';

/** Sesión del personal. La cookie es HttpOnly: aquí solo vive el perfil, en memoria. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly http = inject(HttpClient);
  /** `undefined`: todavía no se consultó a la API. */
  private readonly state = signal<Profile | null | undefined>(undefined);

  readonly profile = computed(() => this.state() ?? null);
  private readonly granted = computed(() => new Set(this.profile()?.permissions ?? []));

  has(...permissions: string[]): boolean {
    return permissions.every((permission) => this.granted().has(permission));
  }

  /** Perfil actual; consulta a la API solo la primera vez. */
  async current(): Promise<Profile | null> {
    return this.state() === undefined ? this.refresh() : this.profile();
  }

  /** Vuelve a leer rol y permisos (pueden cambiar con la sesión abierta). */
  async refresh(): Promise<Profile | null> {
    try {
      this.state.set(await firstValueFrom(this.http.get<Profile>(`${AUTH}/me`)));
    } catch (error) {
      // 403: en este navegador hay una sesión de cliente de la tienda, no del panel.
      if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
        this.state.set(null);
      } else {
        throw error;
      }
    }
    return this.profile();
  }

  async login(username: string, password: string): Promise<Profile> {
    const profile = await firstValueFrom(
      this.http.post<Profile>(`${AUTH}/login`, { username, password }),
    );
    this.state.set(profile);
    return profile;
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await firstValueFrom(this.http.put(`${AUTH}/password`, { currentPassword, newPassword }));
    await this.refresh();
  }

  async logout(): Promise<void> {
    await firstValueFrom(this.http.post(`${AUTH}/logout`, null));
    this.clear();
  }

  clear(): void {
    this.state.set(null);
  }
}
