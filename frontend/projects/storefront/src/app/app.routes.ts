import { Routes } from '@angular/router';
import { accountGuard, anonymousGuard } from './account/account.guards';
import {
  brandOfCatalog,
  brandOfLanding,
  brandOfProduct,
  brandResolver,
  bundleResolver,
  bundlesResolver,
  catalogResolver,
  productResolver,
} from './catalog/catalog.resolvers';
import { siteResolver } from './core/site';
import { StoreLayout } from './layout/store-layout';
import { singleBrandGuard } from './pages/brands/brands.guard';
import { homeResolver } from './pages/home/home.resolver';
import { legalResolver } from './pages/legal/legal.resolver';

/** Todas comparten encabezado y pie. El nombre del sitio se añade solo al título. */
const pages: Routes = [
  {
    path: '',
    pathMatch: 'full',
    resolve: { data: homeResolver },
    loadComponent: () => import('./pages/home/home-page').then((m) => m.HomePage),
  },
  {
    path: 'marcas',
    canActivate: [singleBrandGuard],
    loadComponent: () => import('./pages/brands/brands-page').then((m) => m.BrandsPage),
  },
  {
    path: 'marcas/:marca',
    resolve: { data: brandResolver },
    data: { brandOf: brandOfLanding },
    loadComponent: () => import('./pages/brands/brand-page').then((m) => m.BrandPage),
  },
  {
    path: 'productos',
    resolve: { catalog: catalogResolver },
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
    data: { brandOf: brandOfCatalog },
    loadComponent: () => import('./catalog/catalog-page').then((m) => m.CatalogPage),
  },
  {
    path: 'productos/:producto',
    resolve: { data: productResolver },
    data: { brandOf: brandOfProduct },
    loadComponent: () => import('./catalog/product-page').then((m) => m.ProductPage),
  },
  {
    path: 'combos',
    resolve: { data: bundlesResolver },
    loadComponent: () => import('./catalog/bundles-page').then((m) => m.BundlesPage),
  },
  {
    path: 'combos/:combo',
    resolve: { data: bundleResolver },
    loadComponent: () => import('./catalog/bundle-page').then((m) => m.BundlePage),
  },
  {
    path: 'carrito',
    loadComponent: () => import('./order/cart-page').then((m) => m.CartPage),
  },
  {
    path: 'checkout',
    title: 'Enviar pedido',
    loadComponent: () => import('./order/checkout-page').then((m) => m.CheckoutPage),
  },
  {
    path: 'pedido',
    title: 'Tu pedido',
    loadComponent: () => import('./order/private-order-page').then((m) => m.PrivateOrderPage),
  },
  {
    path: 'como-comprar',
    loadComponent: () => import('./pages/how-to-buy/how-to-buy-page').then((m) => m.HowToBuyPage),
  },
  {
    path: 'contacto',
    loadComponent: () => import('./pages/contact/contact-page').then((m) => m.ContactPage),
  },
  {
    path: 'legal/:pagina',
    resolve: { data: legalResolver },
    loadComponent: () => import('./pages/legal/legal-page').then((m) => m.LegalPage),
  },
  {
    path: 'registro',
    title: 'Crear cuenta',
    canActivate: [anonymousGuard],
    loadComponent: () => import('./account/pages/register-page').then((m) => m.RegisterPage),
  },
  {
    path: 'iniciar-sesion',
    title: 'Iniciar sesión',
    canActivate: [anonymousGuard],
    loadComponent: () => import('./account/pages/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'verificar-correo',
    title: 'Confirmar correo',
    loadComponent: () => import('./account/pages/verify-email-page').then((m) => m.VerifyEmailPage),
  },
  {
    path: 'recuperar-contrasena',
    title: 'Recuperar contraseña',
    loadComponent: () =>
      import('./account/pages/forgot-password-page').then((m) => m.ForgotPasswordPage),
  },
  {
    path: 'restablecer-contrasena',
    title: 'Contraseña nueva',
    loadComponent: () =>
      import('./account/pages/reset-password-page').then((m) => m.ResetPasswordPage),
  },
  {
    path: 'mi-cuenta',
    title: 'Mi cuenta',
    canActivate: [accountGuard],
    loadComponent: () => import('./account/pages/account-page').then((m) => m.AccountPage),
  },
  {
    path: 'mi-cuenta/pedidos',
    title: 'Mis pedidos',
    canActivate: [accountGuard],
    loadComponent: () => import('./account/pages/orders-page').then((m) => m.OrdersPage),
  },
  {
    path: 'mi-cuenta/pedidos/:id',
    title: 'Pedido',
    canActivate: [accountGuard],
    loadComponent: () => import('./account/pages/order-page').then((m) => m.OrderPage),
  },
  {
    path: '**',
    loadComponent: () => import('./pages/not-found/not-found-page').then((m) => m.NotFoundPage),
  },
];

export const routes: Routes = [
  {
    path: '',
    component: StoreLayout,
    resolve: { site: siteResolver },
    // Solo pide algo si todavía no pudo cargar.
    runGuardsAndResolvers: 'always',
    children: pages,
  },
];
