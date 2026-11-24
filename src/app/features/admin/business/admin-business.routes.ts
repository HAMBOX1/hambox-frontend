import { Routes } from '@angular/router';

import { permissionGuard } from '../../../core/guards/permission.guard';
import { PERMISSIONS } from '../../../core/permissions/permission.constants';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/business-page/admin-business-page.component').then((c) => c.AdminBusinessPageComponent),
    canActivate: [permissionGuard([PERMISSIONS.B2B.View])],
  },
];
