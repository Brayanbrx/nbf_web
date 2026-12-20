import { DatePipe, JsonPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, linkedSignal, signal } from '@angular/core';
import { ADMIN, AuditEntry, Page } from '../../core/api';
import { LoadState } from '../../layout/load-state';
import { Pagination } from '../../layout/pagination';

const RESOURCES = [
  { value: 'order', label: 'Pedidos' },
  { value: 'user', label: 'Usuarios' },
  { value: 'role', label: 'Roles' },
  { value: 'customer', label: 'Clientes' },
  { value: 'import', label: 'Excel' },
  { value: 'brand', label: 'Marcas' },
  { value: 'product', label: 'Productos' },
  { value: 'bundle', label: 'Combos' },
  { value: 'category', label: 'Categorías' },
  { value: 'wellness_goal', label: 'Objetivos de bienestar' },
  { value: 'media', label: 'Imágenes' },
  { value: 'page', label: 'Páginas legales' },
  { value: 'settings', label: 'Ajustes' },
  { value: 'backup', label: 'Respaldos' },
];

const ACTIONS: Record<string, string> = {
  'auth.login': 'Inició sesión',
  'auth.login_failed': 'Intento de acceso fallido',
  'auth.password_changed': 'Cambió su contraseña',
  'user.bootstrapped': 'Creó el administrador inicial',
  'user.created': 'Creó un usuario',
  'user.updated': 'Editó un usuario',
  'user.role_assigned': 'Cambió el rol de un usuario',
  'user.enabled': 'Activó un usuario',
  'user.disabled': 'Desactivó un usuario',
  'user.password_reset': 'Restableció la contraseña de un usuario',
  'user.sessions_revoked': 'Cerró las sesiones de un usuario',
  'role.created': 'Creó un rol',
  'role.updated': 'Editó un rol',
  'role.permissions_changed': 'Cambió los permisos de un rol',
  'role.deleted': 'Eliminó un rol',
  'customer.registered': 'Se registró',
  'import.previewed': 'Revisó un Excel de productos',
  'customer.disabled': 'Desactivó una cuenta de cliente',
  'customer.enabled': 'Reactivó una cuenta de cliente',
  'customer.email_verified': 'Confirmó su correo',
  'customer.password_reset': 'Restableció su contraseña',
  'customer.password_changed': 'Cambió su contraseña',
  'brand.created': 'Creó una marca',
  'brand.updated': 'Editó los datos de una marca',
  'brand.theme_updated': 'Cambió el aspecto de una marca',
  'brand.sections_updated': 'Cambió las secciones de una marca',
  'brand.published': 'Publicó una marca',
  'brand.unpublished': 'Retiró una marca de la tienda',
  'brand.archived': 'Archivó una marca',
  'brand.restored': 'Recuperó una marca',
  'brand.reordered': 'Ordenó las marcas',
  'brand.exchange_rate_changed': 'Cambió el tipo de cambio de una marca',
  'brand.featured_updated': 'Cambió los destacados de una marca',
  'bundle.created': 'Creó un combo',
  'bundle.updated': 'Editó un combo',
  'bundle.price_changed': 'Cambió el precio de un combo',
  'bundle.published': 'Publicó un combo',
  'bundle.unpublished': 'Retiró un combo de la tienda',
  'bundle.archived': 'Archivó un combo',
  'bundle.restored': 'Recuperó un combo',
  'product.created': 'Creó un producto',
  'product.updated': 'Editó un producto',
  'product.page_updated': 'Cambió la página de un producto',
  'product.price_changed': 'Cambió el precio de un producto',
  'product.published': 'Publicó un producto',
  'product.unpublished': 'Retiró un producto de la tienda',
  'product.archived': 'Archivó un producto',
  'product.restored': 'Recuperó un producto',
  'category.created': 'Creó una categoría',
  'category.updated': 'Editó una categoría',
  'category.reordered': 'Ordenó categorías',
  'wellness_goal.created': 'Creó un objetivo de bienestar',
  'wellness_goal.updated': 'Editó un objetivo de bienestar',
  'wellness_goal.reordered': 'Ordenó los objetivos de bienestar',
  'media.uploaded': 'Subió una imagen',
  'media.deleted': 'Eliminó una imagen',
  'page.updated': 'Editó una página legal',
  'settings.home_updated': 'Editó la página de inicio',
  'settings.updated': 'Cambió los ajustes del sitio',
  'texts.updated': 'Cambió los textos de la tienda',
  'settings.orders_updated': 'Cambió las reglas de los pedidos',
  'settings.qr_updated': 'Cambió el QR de cobro',
  'order.quoted': 'Envió una cotización',
  'order.accepted': 'Aceptó el total de un pedido',
  'order.cancelled': 'Canceló un pedido',
  'order.expired': 'Marcó un pedido como vencido',
  'order.shipped': 'Registró un envío',
  'order.delivered': 'Registró una entrega',
  'order.link_renewed': 'Creó otro enlace privado de un pedido',
  'payment.verified': 'Registró un pago',
  'payment.refunded': 'Registró una devolución',
  'backup.requested': 'Creó un respaldo',
  'backup.downloaded': 'Descargó un respaldo',
  'backup.delete_requested': 'Eliminó un respaldo',
  'backup.schedule_changed': 'Cambió el horario de los respaldos',
  'backup.restore_requested': 'Pidió restaurar un respaldo',
  'backup.restore_cancelled': 'Canceló una restauración',
  'backup.restored': 'Restauró un respaldo',
};

const ACTORS: Record<string, string> = {
  ADMIN: 'Personal',
  CUSTOMER: 'Cliente',
  GUEST: 'Cliente sin cuenta',
  SYSTEM: 'Sistema',
};

@Component({
  selector: 'spa-audit-page',
  imports: [DatePipe, JsonPipe, LoadState, Pagination],
  template: `
    <h1 class="text-2xl font-semibold">Auditoría</h1>
    <p class="mt-1 text-ink-muted">
      Operaciones sensibles, de la más reciente a la más antigua. No se pueden editar.
    </p>
    <div class="mt-6 max-w-xs">
      <label for="resource" class="field-label">Mostrar</label>
      <select #select id="resource" class="input" (change)="resourceType.set(select.value)">
        <option value="">Todo</option>
        @for (option of resources; track option.value) {
          <option [value]="option.value">{{ option.label }}</option>
        }
      </select>
    </div>
    <div class="mt-6">
      <spa-load-state [resource]="entries" />
      @if (entries.hasValue()) {
        @if (entries.value(); as data) {
          @if (data.items.length) {
            <div
              class="overflow-x-auto rounded-brand bg-surface ring-1 ring-ink/10"
              [attr.aria-busy]="entries.isLoading()"
            >
              <table class="w-full text-left text-sm">
                <caption class="sr-only">
                  Operaciones auditadas
                </caption>
                <thead class="border-b border-ink/10 text-ink-muted">
                  <tr>
                    <th scope="col" class="px-4 py-3 font-medium">Fecha</th>
                    <th scope="col" class="px-4 py-3 font-medium">Quién</th>
                    <th scope="col" class="px-4 py-3 font-medium">Operación</th>
                    <th scope="col" class="px-4 py-3 font-medium">Detalle</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-ink/10">
                  @for (entry of data.items; track entry.id) {
                    <tr class="align-top">
                      <td class="px-4 py-3 whitespace-nowrap">{{ entry.occurredAt | date }}</td>
                      <td class="px-4 py-3">
                        {{ entry.actorLabel ?? actors[entry.actorType] ?? entry.actorType }}
                      </td>
                      <td class="px-4 py-3">{{ actions[entry.action] ?? entry.action }}</td>
                      <td class="px-4 py-3">
                        <details>
                          <summary class="cursor-pointer text-primary">Ver</summary>
                          <pre class="mt-2 max-w-md text-xs whitespace-pre-wrap">{{
                            entry.changes | json
                          }}</pre>
                          <p class="mt-1 text-xs break-all text-ink-muted">
                            {{ entry.resourceType }} {{ entry.resourceId }}
                            @if (entry.requestId) {
                              <br />Petición {{ entry.requestId }}
                            }
                          </p>
                        </details>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <spa-pagination [data]="data" (moved)="page.set($event)" />
          } @else {
            <p class="card" role="status">Todavía no hay operaciones de este tipo.</p>
          }
        }
      }
    </div>
  `,
})
export class AuditPage {
  protected readonly resources = RESOURCES;
  protected readonly actions = ACTIONS;
  protected readonly actors = ACTORS;
  protected readonly resourceType = signal('');
  protected readonly page = linkedSignal({ source: this.resourceType, computation: () => 0 });
  protected readonly entries = httpResource<Page<AuditEntry>>(() => ({
    url: `${ADMIN}/audit`,
    params: { resourceType: this.resourceType(), page: this.page() },
  }));
}
