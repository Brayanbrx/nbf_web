import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  total: number;
}

export interface User {
  id: string;
  username: string;
  email: string;
  fullName: string;
  roleId: string;
  roleName: string;
  protectedRole: boolean;
  enabled: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  version: number;
}

export interface UserWithPassword {
  user: User;
  temporaryPassword: string;
}

export interface Role {
  id: string;
  name: string;
  description: string | null;
  protectedRole: boolean;
  enabled: boolean;
  permissions: string[];
  userCount: number;
  version: number;
}

export interface Permission {
  code: string;
  module: string;
  description: string;
}

export interface AuditEntry {
  id: number;
  occurredAt: string;
  actorType: string;
  actorLabel: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  changes: Record<string, unknown>;
  requestId: string | null;
}

export const ADMIN = '/api/v1/admin';

/** Mutaciones del panel. Las lecturas usan `httpResource` en cada página. */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);

  createUser(body: {
    username: string;
    email: string;
    fullName: string;
    roleId: string;
    currentPassword: string | null;
  }) {
    return firstValueFrom(this.http.post<UserWithPassword>(`${ADMIN}/users`, body));
  }

  updateUser(user: User, fullName: string, email: string) {
    return firstValueFrom(
      this.http.put<User>(`${ADMIN}/users/${user.id}`, { fullName, email, version: user.version }),
    );
  }

  assignRole(user: User, roleId: string, currentPassword: string | null) {
    return firstValueFrom(
      this.http.put<User>(`${ADMIN}/users/${user.id}/role`, {
        roleId,
        currentPassword,
        version: user.version,
      }),
    );
  }

  setUserEnabled(user: User, enabled: boolean) {
    return firstValueFrom(
      this.http.patch<User>(`${ADMIN}/users/${user.id}/status`, { enabled, version: user.version }),
    );
  }

  resetPassword(user: User) {
    return firstValueFrom(
      this.http.post<UserWithPassword>(`${ADMIN}/users/${user.id}/reset-password`, null),
    );
  }

  revokeSessions(user: User) {
    return firstValueFrom(this.http.post(`${ADMIN}/users/${user.id}/revoke-sessions`, null));
  }

  createRole(body: { name: string; description: string; permissions: string[] }) {
    return firstValueFrom(this.http.post<Role>(`${ADMIN}/roles`, body));
  }

  updateRole(role: Role, body: { name: string; description: string; enabled: boolean }) {
    return firstValueFrom(
      this.http.put<Role>(`${ADMIN}/roles/${role.id}`, { ...body, version: role.version }),
    );
  }

  setRolePermissions(role: Role, permissions: string[]) {
    return firstValueFrom(
      this.http.put<Role>(`${ADMIN}/roles/${role.id}/permissions`, {
        permissions,
        version: role.version,
      }),
    );
  }

  deleteRole(role: Role) {
    return firstValueFrom(this.http.delete(`${ADMIN}/roles/${role.id}`));
  }
}
