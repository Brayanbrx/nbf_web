import { httpResource } from '@angular/common/http';
import { Signal, computed, inject } from '@angular/core';
import { SelectOption } from 'shared';
import { ADMIN, Role } from '../../core/api';
import { Session } from '../../core/session';

/** Roles que el operador puede conceder: activos y sin permisos que él no tiene (la API lo exige). */
export function assignableRoles() {
  const session = inject(Session);
  const roles = httpResource<Role[]>(() =>
    session.has('roles.read') ? `${ADMIN}/roles` : undefined,
  );
  const all = computed(() => (roles.hasValue() ? (roles.value() ?? []) : []));
  const options: Signal<SelectOption[]> = computed(() =>
    all()
      .filter((role) => role.enabled && session.has(...role.permissions))
      .map((role) => ({ value: role.id, label: role.name })),
  );
  return {
    roles,
    options,
    isProtected: (id: string) => all().some((role) => role.id === id && role.protectedRole),
  };
}
