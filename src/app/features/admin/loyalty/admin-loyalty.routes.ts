import { Routes } from '@angular/router';

import { permissionGuard } from '../../../core/guards/permission.guard';
import { PERMISSIONS } from '../../../core/permissions/permission.constants';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/loyalty-ranks-page/admin-loyalty-ranks-page.component').then(
        (c) => c.AdminLoyaltyRanksPageComponent,
      ),
    canActivate: [permissionGuard([PERMISSIONS.Loyalty.View])],
  },
];
