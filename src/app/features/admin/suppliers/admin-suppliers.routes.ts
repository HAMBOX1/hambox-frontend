import { Routes } from '@angular/router';

import { permissionGuard } from '../../../core/guards/permission.guard';
import { unsavedChangesGuard } from '../../../core/guards/unsaved-changes.guard';
import { PERMISSIONS } from '../../../core/permissions/permission.constants';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/suppliers-list-page/suppliers-list-page.component').then(
        (c) => c.SuppliersListPageComponent,
      ),
    canActivate: [permissionGuard([PERMISSIONS.Suppliers.View])],
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./pages/supplier-detail-page/supplier-detail-page.component').then(
        (c) => c.SupplierDetailPageComponent,
      ),
    canActivate: [permissionGuard([PERMISSIONS.Suppliers.Create])],
    canDeactivate: [unsavedChangesGuard],
  },
  {
    path: 'price-search',
    loadComponent: () =>
      import('./pages/supplier-price-search-page/supplier-price-search-page.component').then(
        (c) => c.SupplierPriceSearchPageComponent,
      ),
    canActivate: [permissionGuard([PERMISSIONS.Suppliers.View])],
  },
  {
    path: ':id/map-products',
    loadComponent: () =>
      import('./pages/map-products-page/map-products-page.component').then(
        (c) => c.MapProductsPageComponent,
      ),
    canActivate: [permissionGuard([PERMISSIONS.Suppliers.ManageMappings])],
  },
  {
    path: ':id/catalog',
    loadComponent: () =>
      import('./pages/supplier-catalog-page/supplier-catalog-page.component').then(
        (c) => c.SupplierCatalogPageComponent,
      ),
    canActivate: [permissionGuard([PERMISSIONS.Suppliers.View])],
  },
  {
    path: ':id/mappings',
    loadComponent: () =>
      import('./pages/supplier-mappings-page/supplier-mappings-page.component').then(
        (c) => c.SupplierMappingsPageComponent,
      ),
    canActivate: [permissionGuard([PERMISSIONS.Suppliers.View])],
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/supplier-detail-page/supplier-detail-page.component').then(
        (c) => c.SupplierDetailPageComponent,
      ),
    canActivate: [permissionGuard([PERMISSIONS.Suppliers.View])],
    canDeactivate: [unsavedChangesGuard],
  },
];
