import { Routes } from '@angular/router';

import { permissionGuard } from '../../../core/guards/permission.guard';
import { PERMISSIONS } from '../../../core/permissions/permission.constants';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/stars-manager-page/admin-stars-manager-page.component').then(
        (c) => c.AdminStarsManagerPageComponent,
      ),
    canActivate: [permissionGuard([PERMISSIONS.Stars.View])],
  },
  {
    path: 'missions',
    loadComponent: () =>
      import('./pages/missions-page/admin-missions-page.component').then((c) => c.AdminMissionsPageComponent),
    canActivate: [permissionGuard([PERMISSIONS.Stars.View])],
  },
  {
    path: 'cosmetics',
    loadComponent: () =>
      import('./pages/cosmetics-page/admin-cosmetics-page.component').then((c) => c.AdminCosmeticsPageComponent),
    canActivate: [permissionGuard([PERMISSIONS.Stars.View])],
  },
  {
    path: 'rewards',
    loadComponent: () =>
      import('./pages/rewards-page/admin-rewards-page.component').then(
        (c) => c.AdminRewardsPageComponent,
      ),
    canActivate: [permissionGuard([PERMISSIONS.Stars.View])],
  },
];
