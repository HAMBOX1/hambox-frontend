import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { PERMISSIONS } from '../../../../core/permissions/permission.constants';
import { PermissionService } from '../../../../core/permissions/permission.service';
import { CatalogExportScope } from '../../import-export/models/import-export.model';
import { CatalogImportExportApiService } from '../../import-export/services/catalog-import-export-api.service';
import { CatalogSheetActionsComponent } from './catalog-sheet-actions.component';

const P = PERMISSIONS.Catalog;

function setup(granted: readonly string[], entityType: 'Categories' | 'Pricing' | 'FilterLists', scope?: () => Promise<CatalogExportScope>, pickFrom?: { id: string; label: string }[]) {
  const api = {
    exportCatalog: vi.fn((_: unknown) => of('job-1')),
    getJob: vi.fn(() => of({ id: 'job-1', status: 'Completed', resultFileName: 'x.xlsx', progressPercent: 100 })),
    downloadJobResult: vi.fn(() => of(new Blob(['x']))),
    downloadTemplate: vi.fn(() => of(new Blob(['x']))),
  };
  const router = { navigate: vi.fn() };
  TestBed.configureTestingModule({
    imports: [CatalogSheetActionsComponent],
    providers: [
      provideTranslateService(),
      MessageService,
      { provide: Router, useValue: router },
      { provide: CatalogImportExportApiService, useValue: api },
      { provide: PermissionService, useValue: { hasPermission: (p: string) => granted.includes(p) } },
    ],
  });
  const fixture = TestBed.createComponent(CatalogSheetActionsComponent);
  fixture.componentRef.setInput('entityType', entityType);
  if (scope) {
    fixture.componentRef.setInput('scope', scope);
  }
  if (pickFrom) {
    fixture.componentRef.setInput('pickFrom', pickFrom);
  }
  const actions = fixture.componentInstance as unknown as {
    picked: { set: (ids: string[]) => void };
    exportPicked: () => Promise<void>;
    actions: () => { id: string; run: () => Promise<void> | void }[];
  };
  const run = (id: string) => actions.actions().find((a) => a.id === id)!.run();
  return { api, router, run, actions, ids: () => actions.actions().map((a) => a.id) };
}

describe('CatalogSheetActionsComponent', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
  });

  it('offers only what the staff member may do', () => {
    expect(setup([P.Products.Export], 'Categories').ids()).toEqual(['export']);
    TestBed.resetTestingModule();
    expect(setup([P.Products.Import], 'Categories').ids()).toEqual(['template', 'import']);
  });

  it('lets only those who may edit filter lists import them', () => {
    expect(setup([P.Products.Import, P.Products.Export], 'FilterLists').ids()).toEqual(['template', 'export']);
    TestBed.resetTestingModule();
    expect(setup([P.Products.Import, P.Categories.Edit], 'FilterLists').ids()).toEqual(['template', 'import']);
  });

  it('exports the whole category sheet and downloads it', async () => {
    const { api, run } = setup([P.Products.Export], 'Categories');

    await run('export');

    expect(api.exportCatalog.mock.lastCall?.[0]).toMatchObject({ entityType: 'Categories', format: 'Xlsx', exportEntireCatalog: true });
    await vi.waitFor(() => expect(api.downloadJobResult).toHaveBeenCalledWith('job-1'));
  });

  it('exports the prices of the products on screen, with costs only for staff who may see them', async () => {
    const scope = async (): Promise<CatalogExportScope> => ({ selectAllMatching: true, exportEntireCatalog: false, categoryId: 'c1' });
    const blind = setup([P.Products.Export], 'Pricing', scope);
    await blind.run('export');
    expect(blind.api.exportCatalog.mock.lastCall?.[0]).toMatchObject({
      entityType: 'Pricing', categoryId: 'c1', selectAllMatching: true, exportEntireCatalog: false, options: { includeSuppliers: false },
    });

    TestBed.resetTestingModule();
    const sees = setup([P.Products.Export, P.Inventory.ViewCosts], 'Pricing', scope);
    await sees.run('export');
    expect(sees.api.exportCatalog.mock.lastCall?.[0]).toMatchObject({ options: { includeSuppliers: true } });
  });

  it('exports nothing when the products to export cannot be worked out', async () => {
    const { api, run } = setup([P.Products.Export], 'Pricing', () => Promise.reject(new Error('offline')));

    await run('export');

    expect(api.exportCatalog).not.toHaveBeenCalled();
  });

  it('opens the import wizard on the same kind of sheet', async () => {
    const { router, run } = setup([P.Products.Import], 'Pricing');

    await run('import');

    expect(router.navigate).toHaveBeenCalledWith(['/admin/products/import'], { queryParams: { entity: 'Pricing' } });
  });

  it('exports only the categories that were picked', async () => {
    const { api, actions, run, ids } = setup([P.Products.Export], 'Categories', undefined, [{ id: 'c1', label: 'Games' }, { id: 'c2', label: 'Cards' }]);
    expect(ids()).toEqual(['export', 'selected']);

    await run('selected');
    expect(api.exportCatalog).not.toHaveBeenCalled();
    actions.picked.set(['c2']);
    await actions.exportPicked();

    expect(api.exportCatalog.mock.lastCall?.[0]).toMatchObject({ entityType: 'Categories', recordIds: ['c2'], exportEntireCatalog: false, selectAllMatching: false });
  });
});
