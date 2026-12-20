import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface CustomerProfile {
  name: string;
  email: string;
  phone: string | null;
}

export interface AddressInput {
  label: string;
  recipient: string;
  city: string;
  addressLine: string;
  reference: string;
  phone: string;
  isDefault: boolean;
}

export interface Address extends Omit<AddressInput, 'reference' | 'phone'> {
  id: string;
  reference: string | null;
  phone: string | null;
}

const AUTH = '/api/v1/customer/auth';
export const CUSTOMER = '/api/v1/customer';

/**
 * Cuenta voluntaria del cliente. Solo se usa en el navegador (rutas RenderMode.Client): la cookie de sesión
 * es HttpOnly y el perfil vive en memoria, nunca en localStorage ni en el HTML del servidor.
 */
@Injectable({ providedIn: 'root' })
export class Account {
  private readonly http = inject(HttpClient);
  /** `undefined`: todavía no se consultó a la API. */
  private readonly state = signal<CustomerProfile | null | undefined>(undefined);

  readonly profile = computed(() => this.state() ?? null);

  async current(): Promise<CustomerProfile | null> {
    return this.state() === undefined ? this.refresh() : this.profile();
  }

  /** Pregunta quién está conectado: en otra pestaña pudo cambiar. */
  async refresh(): Promise<CustomerProfile | null> {
    try {
      this.state.set(await firstValueFrom(this.http.get<CustomerProfile>(`${CUSTOMER}/me`)));
    } catch (error) {
      // 403: en este navegador hay una sesión del panel, que no es una cuenta de cliente.
      if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
        this.state.set(null);
      } else {
        throw error;
      }
    }
    return this.profile();
  }

  register(body: { name: string; email: string; password: string }) {
    return firstValueFrom(this.http.post(`${AUTH}/register`, body));
  }

  verifyEmail(token: string) {
    return firstValueFrom(this.http.post(`${AUTH}/verify-email`, { token }));
  }

  resendVerification(email: string) {
    return firstValueFrom(this.http.post(`${AUTH}/resend-verification`, { email }));
  }

  async login(email: string, password: string): Promise<void> {
    await firstValueFrom(this.http.post(`${AUTH}/login`, { email, password }));
    this.state.set(undefined);
  }

  async logout(): Promise<void> {
    await firstValueFrom(this.http.post(`${AUTH}/logout`, null));
    this.clear();
  }

  forgotPassword(email: string) {
    return firstValueFrom(this.http.post(`${AUTH}/forgot-password`, { email }));
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    await firstValueFrom(this.http.post(`${AUTH}/reset-password`, { token, newPassword }));
    // El cambio cierra todas las sesiones, también la de este navegador.
    this.clear();
  }

  async updateProfile(name: string, phone: string): Promise<void> {
    this.state.set(
      await firstValueFrom(this.http.patch<CustomerProfile>(`${CUSTOMER}/me`, { name, phone })),
    );
  }

  changePassword(currentPassword: string, newPassword: string) {
    return firstValueFrom(
      this.http.put(`${CUSTOMER}/me/password`, { currentPassword, newPassword }),
    );
  }

  addAddress(address: AddressInput) {
    return firstValueFrom(this.http.post<Address>(`${CUSTOMER}/addresses`, address));
  }

  updateAddress(id: string, address: AddressInput) {
    return firstValueFrom(this.http.put<Address>(`${CUSTOMER}/addresses/${id}`, address));
  }

  deleteAddress(id: string) {
    return firstValueFrom(this.http.delete(`${CUSTOMER}/addresses/${id}`));
  }

  clear(): void {
    this.state.set(null);
  }
}
