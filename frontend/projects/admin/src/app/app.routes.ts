import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/welcome/welcome-page').then((m) => m.WelcomePage),
  },
  // Cualquier ruta del panel carga la SPA (fallback del servidor) y vuelve al inicio hasta F2.
  { path: '**', redirectTo: '' },
];
