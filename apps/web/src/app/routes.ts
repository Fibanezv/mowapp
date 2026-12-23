import type { Routes } from '@angular/router';
import { allowed, passwordPending, signedIn, signedOut } from './core/session';

export const routes: Routes = [
  {
    path: 'entrar',
    title: 'Iniciar sesión · Mowapp',
    canActivate: [signedOut],
    loadComponent: () => import('./pages/login').then((m) => m.LoginPage),
  },
  {
    path: 'contrasena',
    title: 'Elige tu contraseña · Mowapp',
    canActivate: [passwordPending],
    loadComponent: () => import('./pages/first-password').then((m) => m.FirstPasswordPage),
  },
  {
    path: '',
    canActivate: [signedIn],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Panel · Mowapp',
        loadComponent: () => import('./pages/dashboard').then((m) => m.DashboardPage),
      },
      {
        path: 'parcelas',
        title: 'Parcelas · Mowapp',
        loadComponent: () => import('./pages/plots').then((m) => m.PlotsPage),
      },
      {
        path: 'labores',
        title: 'Labores · Mowapp',
        loadComponent: () => import('./pages/activities').then((m) => m.ActivitiesPage),
      },
      {
        path: 'equipo',
        title: 'Equipo · Mowapp',
        canActivate: [allowed('team.manage')],
        loadComponent: () => import('./pages/team').then((m) => m.TeamPage),
      },
      {
        path: 'empresa',
        title: 'Empresa · Mowapp',
        loadComponent: () => import('./pages/organization').then((m) => m.OrganizationPage),
      },
      {
        path: 'cuenta',
        title: 'Mi cuenta · Mowapp',
        loadComponent: () => import('./pages/account').then((m) => m.AccountPage),
      },
      {
        path: 'sistema',
        title: 'Componentes · Mowapp',
        loadComponent: () => import('./pages/system').then((m) => m.SystemPage),
      },
      { path: '**', redirectTo: '/' },
    ],
  },
];
