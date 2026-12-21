import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { INVENTORY_API } from '../../../../core/api/api-endpoints';
import { provideApiTestBed } from '../../../../testing/common-test.providers';
import { InventorySupplierDto } from '../../models/inventory-api.model';
import { ProductEditorFacade } from '../../services/product-editor.facade';
import { VariantInventoryPanelComponent } from './variant-inventory-panel.component';

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function supplier(id: string, companyName: string): InventorySupplierDto {
  return {
    id, companyName, contactPerson: null, email: null, phone: null, website: null,
    country: null, currency: 'USD', notes: null, status: 'Active',
  };
}

describe('VariantInventoryPanelComponent — adding a supplier', () => {
  let http: HttpTestingController;
  // Protected members are reached through `any`: the template is their only other caller.
  let panel: any;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideApiTestBed(), ProductEditorFacade] });
    http = TestBed.inject(HttpTestingController);
    panel = TestBed.runInInjectionContext(
      () => TestBed.createComponent(VariantInventoryPanelComponent).componentInstance,
    );
    panel.toggleAdvanced();
    http.expectOne((r) => r.url.endsWith(INVENTORY_API.suppliers)).flush([supplier('s1', 'Old Vendor')]);
    await flush();
    panel.openSupplierDialog();
  });

  it('creates the supplier, refreshes the list and selects it', async () => {
    panel.supplierName.set('  New Vendor ');
    panel.supplierPhone.set(' 0790000000 ');
    const saving = panel.saveSupplier();

    const post = http.expectOne((r) => r.method === 'POST' && r.url.endsWith(INVENTORY_API.suppliers));
    expect(post.request.body).toEqual({
      companyName: 'New Vendor', contactPerson: null, phone: '0790000000', email: null, currency: 'USD',
    });
    post.flush('s2');
    await flush();
    http
      .expectOne((r) => r.method === 'GET' && r.url.endsWith(INVENTORY_API.suppliers))
      .flush([supplier('s1', 'Old Vendor'), supplier('s2', 'New Vendor')]);
    await saving;

    expect(panel.supplierId()).toBe('s2');
    expect(panel.supplierOptions().map((o: { label: string }) => o.label)).toContain('New Vendor');
    expect(panel.supplierDialogOpen()).toBe(false);
  });

  it('selects the existing supplier instead of adding the same name twice', async () => {
    panel.supplierName.set('old vendor');
    await panel.saveSupplier();

    http.expectNone((r) => r.method === 'POST');
    expect(panel.supplierId()).toBe('s1');
    expect(panel.supplierDialogOpen()).toBe(false);
  });

  it('keeps the dialog and what was typed when saving fails', async () => {
    panel.supplierName.set('New Vendor');
    const saving = panel.saveSupplier();
    http
      .expectOne((r) => r.method === 'POST')
      .flush({ detail: 'nope' }, { status: 400, statusText: 'Bad Request' });
    await saving;

    expect(panel.supplierDialogOpen()).toBe(true);
    expect(panel.supplierName()).toBe('New Vendor');
    expect(panel.supplierId()).toBeNull();
  });
});
