import { Component, computed, inject, input, model, signal } from '@angular/core';
import { Permission } from '../../core/api';
import { Session } from '../../core/session';

interface Group {
  module: string;
  permissions: Permission[];
}

/** Permisos agrupados por módulo, con búsqueda. Los que el operador no tiene se ven pero no se cambian. */
@Component({
  selector: 'spa-permission-picker',
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="w-full max-w-sm">
        <label for="permission-filter" class="field-label">Buscar permiso</label>
        <input
          #filter
          id="permission-filter"
          type="search"
          class="input"
          autocomplete="off"
          (input)="query.set(filter.value)"
          (keydown.enter)="$event.preventDefault()"
        />
      </div>
      <p class="text-sm text-ink-muted" role="status">
        {{ selected().size }} de {{ catalog().length }} seleccionados
      </p>
    </div>
    @for (group of groups(); track group.module) {
      <fieldset class="mt-5 border-t border-ink/10 pt-4">
        <legend class="sr-only">{{ group.module }}</legend>
        <div class="flex items-center justify-between gap-3">
          <p class="font-medium" aria-hidden="true">{{ group.module }}</p>
          @if (!readonly() && changeable(group).length > 1) {
            <button type="button" class="btn-link text-sm" (click)="toggleGroup(group)">
              {{ allSelected(group) ? 'Quitar todos' : 'Seleccionar todos' }}
              <span class="sr-only">de {{ group.module }}</span>
            </button>
          }
        </div>
        <div class="grid gap-x-6 sm:grid-cols-2">
          @for (permission of group.permissions; track permission.code) {
            <label class="flex min-h-11 items-center gap-3 py-1.5">
              <input
                type="checkbox"
                class="size-5 shrink-0 accent-primary"
                [value]="permission.code"
                [checked]="selected().has(permission.code)"
                [disabled]="readonly() || !session.has(permission.code)"
                (change)="toggle(permission.code)"
              />
              <span>
                {{ permission.description }}
                <span class="block text-xs text-ink-muted">{{ permission.code }}</span>
              </span>
            </label>
          }
        </div>
      </fieldset>
    } @empty {
      <p class="mt-5" role="status">Ningún permiso coincide con «{{ query() }}».</p>
    }
  `,
})
export class PermissionPicker {
  readonly catalog = input.required<Permission[]>();
  readonly selected = model.required<ReadonlySet<string>>();
  readonly readonly = input(false);

  protected readonly session = inject(Session);
  protected readonly query = signal('');
  protected readonly groups = computed<Group[]>(() => {
    const query = normalize(this.query());
    const byModule = new Map<string, Permission[]>();
    for (const permission of this.catalog()) {
      if (
        normalize(`${permission.module} ${permission.description} ${permission.code}`).includes(
          query,
        )
      ) {
        byModule.set(permission.module, [...(byModule.get(permission.module) ?? []), permission]);
      }
    }
    return [...byModule].map(([module, permissions]) => ({ module, permissions }));
  });

  protected changeable(group: Group): Permission[] {
    return group.permissions.filter((permission) => this.session.has(permission.code));
  }

  protected allSelected(group: Group): boolean {
    return this.changeable(group).every((permission) => this.selected().has(permission.code));
  }

  protected toggle(code: string): void {
    const next = new Set(this.selected());
    if (!next.delete(code)) {
      next.add(code);
    }
    this.selected.set(next);
  }

  protected toggleGroup(group: Group): void {
    const next = new Set(this.selected());
    const remove = this.allSelected(group);
    this.changeable(group).forEach(({ code }) => (remove ? next.delete(code) : next.add(code)));
    this.selected.set(next);
  }
}

/** Sin mayúsculas ni tildes, para que «categoria» encuentre «Categorías». */
function normalize(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}
