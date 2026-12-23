import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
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
    path: 'sistema',
    title: 'Sistema visual · Mowapp',
    loadComponent: () => import('./pages/system').then((m) => m.SystemPage),
  },
  { path: '**', redirectTo: '' },
];
