import { Routes } from '@angular/router';
import { passwordChangeGuard, permissionGuard, sessionGuard } from './core/guards';
import { pendingChangesGuard } from './core/pending-changes';

const SUFFIX = ' | Panel Salud Plena';

/** Ocultar rutas es solo comodidad: cada permiso lo exige la API. */
export const routes: Routes = [
  {
    path: 'iniciar-sesion',
    title: 'Iniciar sesión' + SUFFIX,
    loadComponent: () => import('./pages/login/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'cambiar-contrasena',
    title: 'Cambiar contraseña' + SUFFIX,
    canActivate: [passwordChangeGuard],
    loadComponent: () =>
      import('./pages/password/forced-password-page').then((m) => m.ForcedPasswordPage),
  },
  {
    path: '',
    canActivate: [sessionGuard],
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      {
        path: 'clientes',
        title: 'Clientes' + SUFFIX,
        canActivate: [permissionGuard('customers.read')],
        loadComponent: () =>
          import('./pages/customers/customers-page').then((m) => m.CustomersPage),
      },
      {
        path: 'clientes/:id',
        title: 'Cuenta de cliente' + SUFFIX,
        canActivate: [permissionGuard('customers.read')],
        loadComponent: () => import('./pages/customers/customer-page').then((m) => m.CustomerPage),
      },
      {
        path: '',
        pathMatch: 'full',
        title: 'Inicio' + SUFFIX,
        loadComponent: () => import('./pages/home/home-page').then((m) => m.HomePage),
      },
      {
        path: 'pedidos',
        title: 'Pedidos' + SUFFIX,
        canActivate: [permissionGuard('orders.read')],
        loadComponent: () => import('./pages/orders/orders-page').then((m) => m.OrdersPage),
      },
      {
        path: 'pedidos/:id',
        title: 'Pedido' + SUFFIX,
        canActivate: [permissionGuard('orders.read')],
        loadComponent: () => import('./pages/orders/order-page').then((m) => m.OrderPage),
      },
      {
        path: 'marcas',
        title: 'Marcas' + SUFFIX,
        canActivate: [permissionGuard('brands.read')],
        loadComponent: () => import('./pages/brands/brands-page').then((m) => m.BrandsPage),
      },
      {
        path: 'marcas/nueva',
        title: 'Nueva marca' + SUFFIX,
        canActivate: [permissionGuard('brands.create')],
        loadComponent: () =>
          import('./pages/brands/brand-create-page').then((m) => m.BrandCreatePage),
      },
      {
        path: 'marcas/:id',
        title: 'Marca' + SUFFIX,
        canActivate: [permissionGuard('brands.read')],
        loadComponent: () => import('./pages/brands/brand-page').then((m) => m.BrandPage),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'datos' },
          {
            path: 'datos',
            title: 'Marca' + SUFFIX,
            canDeactivate: [pendingChangesGuard],
            loadComponent: () =>
              import('./pages/brands/brand-data-tab').then((m) => m.BrandDataTab),
          },
          {
            path: 'aspecto',
            title: 'Aspecto de la marca' + SUFFIX,
            canDeactivate: [pendingChangesGuard],
            loadComponent: () =>
              import('./pages/brands/brand-theme-tab').then((m) => m.BrandThemeTab),
          },
          {
            path: 'secciones',
            title: 'Secciones de la marca' + SUFFIX,
            canDeactivate: [pendingChangesGuard],
            loadComponent: () =>
              import('./pages/brands/brand-sections-tab').then((m) => m.BrandSectionsTab),
          },
          {
            path: 'destacados',
            title: 'Destacados de la marca' + SUFFIX,
            canDeactivate: [pendingChangesGuard],
            loadComponent: () =>
              import('./pages/brands/brand-featured-tab').then((m) => m.BrandFeaturedTab),
          },
          {
            path: 'tipo-de-cambio',
            title: 'Tipo de cambio' + SUFFIX,
            loadComponent: () =>
              import('./pages/brands/brand-rate-tab').then((m) => m.BrandRateTab),
          },
        ],
      },
      {
        path: 'productos',
        title: 'Productos' + SUFFIX,
        canActivate: [permissionGuard('products.read')],
        loadComponent: () => import('./pages/products/products-page').then((m) => m.ProductsPage),
      },
      {
        path: 'productos/nuevo',
        title: 'Nuevo producto' + SUFFIX,
        canActivate: [permissionGuard('products.read', 'products.create')],
        loadComponent: () =>
          import('./pages/products/product-create-page').then((m) => m.ProductCreatePage),
      },
      {
        path: 'productos/excel',
        title: 'Importar Excel' + SUFFIX,
        canActivate: [permissionGuard('products.read', 'catalog.import.preview')],
        loadComponent: () => import('./pages/products/import-page').then((m) => m.ImportPage),
      },
      {
        path: 'productos/fotos',
        title: 'Subir fotos en ZIP' + SUFFIX,
        canActivate: [permissionGuard('products.read', 'catalog.import.preview')],
        loadComponent: () =>
          import('./pages/products/photo-import-page').then((m) => m.PhotoImportPage),
      },
      {
        path: 'productos/:id',
        title: 'Producto' + SUFFIX,
        canActivate: [permissionGuard('products.read')],
        loadComponent: () => import('./pages/products/product-page').then((m) => m.ProductPage),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'datos' },
          {
            path: 'datos',
            title: 'Producto' + SUFFIX,
            canDeactivate: [pendingChangesGuard],
            loadComponent: () =>
              import('./pages/products/product-data-tab').then((m) => m.ProductDataTab),
          },
          {
            path: 'pagina',
            title: 'Página del producto' + SUFFIX,
            canDeactivate: [pendingChangesGuard],
            loadComponent: () =>
              import('./pages/products/product-page-tab').then((m) => m.ProductPageTab),
          },
        ],
      },
      {
        path: 'combos',
        title: 'Combos' + SUFFIX,
        canActivate: [permissionGuard('bundles.read')],
        loadComponent: () => import('./pages/bundles/bundles-page').then((m) => m.BundlesPage),
      },
      {
        path: 'combos/nuevo',
        title: 'Nuevo combo' + SUFFIX,
        canActivate: [permissionGuard('bundles.read', 'bundles.create')],
        loadComponent: () =>
          import('./pages/bundles/bundle-create-page').then((m) => m.BundleCreatePage),
      },
      {
        path: 'combos/:id',
        title: 'Combo' + SUFFIX,
        canActivate: [permissionGuard('bundles.read')],
        canDeactivate: [pendingChangesGuard],
        loadComponent: () => import('./pages/bundles/bundle-page').then((m) => m.BundlePage),
      },
      {
        path: 'categorias',
        title: 'Categorías' + SUFFIX,
        canActivate: [permissionGuard('categories.read')],
        loadComponent: () =>
          import('./pages/categories/categories-page').then((m) => m.CategoriesPage),
      },
      {
        path: 'objetivos',
        title: 'Objetivos de bienestar' + SUFFIX,
        canActivate: [permissionGuard('wellness.read')],
        loadComponent: () => import('./pages/goals/goals-page').then((m) => m.GoalsPage),
      },
      {
        path: 'imagenes',
        title: 'Imágenes' + SUFFIX,
        canActivate: [permissionGuard('media.read')],
        loadComponent: () => import('./pages/media/media-page').then((m) => m.MediaPage),
      },
      {
        path: 'paginas',
        title: 'Páginas legales' + SUFFIX,
        canActivate: [permissionGuard('content.read')],
        loadComponent: () =>
          import('./pages/content/content-list-page').then((m) => m.ContentListPage),
      },
      {
        path: 'paginas/:slug',
        title: 'Página legal' + SUFFIX,
        canActivate: [permissionGuard('content.read')],
        canDeactivate: [pendingChangesGuard],
        loadComponent: () =>
          import('./pages/content/content-edit-page').then((m) => m.ContentEditPage),
      },
      {
        path: 'respaldos',
        title: 'Respaldos' + SUFFIX,
        canActivate: [permissionGuard('backups.read')],
        loadComponent: () => import('./pages/backups/backups-page').then((m) => m.BackupsPage),
      },
      {
        path: 'pagina-de-inicio',
        title: 'Página de inicio' + SUFFIX,
        canActivate: [permissionGuard('settings.read')],
        canDeactivate: [pendingChangesGuard],
        loadComponent: () => import('./pages/home-editor/home-editor').then((m) => m.HomeEditor),
      },
      {
        path: 'ajustes',
        canActivate: [permissionGuard('settings.read')],
        loadComponent: () =>
          import('./pages/settings/settings-layout').then((m) => m.SettingsLayout),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'sitio' },
          {
            path: 'sitio',
            title: 'Ajustes del sitio' + SUFFIX,
            canDeactivate: [pendingChangesGuard],
            loadComponent: () =>
              import('./pages/settings/settings-page').then((m) => m.SettingsPage),
          },
          {
            path: 'textos',
            title: 'Textos de la tienda' + SUFFIX,
            canDeactivate: [pendingChangesGuard],
            loadComponent: () => import('./pages/settings/texts-page').then((m) => m.TextsPage),
          },
          {
            path: 'pedidos',
            title: 'Ajustes de pedidos' + SUFFIX,
            canDeactivate: [pendingChangesGuard],
            loadComponent: () =>
              import('./pages/settings/order-settings-page').then((m) => m.OrderSettingsPage),
          },
        ],
      },
      {
        path: 'usuarios',
        title: 'Usuarios' + SUFFIX,
        canActivate: [permissionGuard('users.read')],
        loadComponent: () => import('./pages/users/users-page').then((m) => m.UsersPage),
      },
      {
        path: 'usuarios/nuevo',
        title: 'Nuevo usuario' + SUFFIX,
        canActivate: [permissionGuard('users.create', 'users.assign_role', 'roles.read')],
        loadComponent: () => import('./pages/users/user-create-page').then((m) => m.UserCreatePage),
      },
      {
        path: 'usuarios/:id',
        title: 'Usuario' + SUFFIX,
        canActivate: [permissionGuard('users.read')],
        loadComponent: () => import('./pages/users/user-page').then((m) => m.UserPage),
      },
      {
        path: 'roles',
        title: 'Roles' + SUFFIX,
        canActivate: [permissionGuard('roles.read')],
        loadComponent: () => import('./pages/roles/roles-page').then((m) => m.RolesPage),
      },
      {
        path: 'roles/nuevo',
        title: 'Nuevo rol' + SUFFIX,
        canActivate: [permissionGuard('roles.create')],
        loadComponent: () => import('./pages/roles/role-create-page').then((m) => m.RoleCreatePage),
      },
      {
        path: 'roles/:id',
        title: 'Rol' + SUFFIX,
        canActivate: [permissionGuard('roles.read')],
        loadComponent: () => import('./pages/roles/role-page').then((m) => m.RolePage),
      },
      {
        path: 'auditoria',
        title: 'Auditoría' + SUFFIX,
        canActivate: [permissionGuard('audit.read')],
        loadComponent: () => import('./pages/audit/audit-page').then((m) => m.AuditPage),
      },
      {
        path: 'mi-contrasena',
        title: 'Mi contraseña' + SUFFIX,
        loadComponent: () =>
          import('./pages/password/own-password-page').then((m) => m.OwnPasswordPage),
      },
      {
        path: 'sin-acceso',
        title: 'Sin acceso' + SUFFIX,
        loadComponent: () => import('./pages/messages/forbidden-page').then((m) => m.ForbiddenPage),
      },
      {
        path: '**',
        title: 'Página no encontrada' + SUFFIX,
        loadComponent: () => import('./pages/messages/not-found-page').then((m) => m.NotFoundPage),
      },
    ],
  },
];
