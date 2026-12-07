import { Routes } from '@angular/router';

export const ACTIVOS_FIJOS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./activos-fijos.page').then(m => m.ActivosFijosPage)
  }
];