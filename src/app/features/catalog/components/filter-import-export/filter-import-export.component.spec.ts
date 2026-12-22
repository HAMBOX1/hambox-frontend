import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { vi } from 'vitest';

import en from '../../../../../../public/assets/i18n/en.json';
import { PERMISSIONS } from '../../../../core/permissions/permission.constants';
import { PermissionService } from '../../../../core/permissions/permission.service';
import { API_BASE_URL } from '../../../../core/tokens/api-base-url.token';
import { FilterImportExportComponent } from './filter-import-export.component';

const P = PERMISSIONS.Catalog;
const preview = (over: object = {}) => ({
  totalRows: 3, productsToChange: 1, variantsToChange: 1, filtersToCreate: 0, filtersToUpdate: 0, unchangedRows: 1, totalChanges: 2,
  valuesToAdd: 2, valuesToRemove: 0, errors: [], warnings: [], newValues: [], applied: false, logId: null, fingerprint: 'stamp',
  changes: [
    { productId: 'p', productName: 'Halo', filterKey: 'region', oldValues: '', newValues: 'Global', oldFollows: false, newFollows: false },
    { productId: 'p', productName: 'Halo', filterKey: 'region', oldValues: 'Global', newValues: 'US', variantId: 'v', sku: 'HALO-US', oldFollows: true, newFollows: false },
  ],
  ...over,
});

function setup(granted: readonly string[] = [P.Products.View, P.Products.Edit, P.Categories.View, P.Categories.Edit]) {
  TestBed.configureTestingModule({
    imports: [FilterImportExportComponent],
    providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideTranslateService(), MessageService,
      { provide: API_BASE_URL, useValue: '' },
      { provide: PermissionService, useValue: { isOwner: () => false, hasPermission: (p: string) => granted.includes(p), hasAnyPermission: (...p: string[]) => p.some((x) => granted.includes(x)) } },
    ],
  });
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('en', en);
  translate.use('en');
  const http = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(FilterImportExportComponent);
  fixture.detectChanges();
  http.match('/api/v1/filters/import/logs').forEach((r) => r.flush([]));
  const page = fixture.componentInstance as unknown as {
    file: { set: (f: File) => void }; kind: { set: (k: string) => void }; canApply: () => boolean; run: (apply: boolean) => Promise<void>;
  };
  const host = fixture.nativeElement as HTMLElement;
  const text = () => { fixture.detectChanges(); return host.textContent!.replace(/\s+/g, ' '); };
  const send = async (apply: boolean, answer: object) => {
    const done = page.run(apply);
    const request = http.expectOne((r) => r.url.startsWith('/api/v1/filters/import/') && r.method === 'POST');
    request.flush(answer);
    if (apply) {
      await vi.waitFor(() => http.match('/api/v1/filters/import/logs').forEach((r) => r.flush([])));
      await Promise.resolve();
      http.match('/api/v1/filters/import/logs').forEach((r) => r.flush([]));
    }
    await done;
    return { url: request.request.url, form: request.request.body as FormData };
  };
  page.file.set(new File(['x'], 'a.xlsx'));
  return { page, text, send, host, http };
}

describe('FilterImportExportComponent', () => {
  it('tells products and variants apart, and says when a variant followed its product', async () => {
    const { text, send, page } = setup();

    await send(false, preview());

    expect(text()).toContain('1 products and 1 variants change');
    expect(text()).toContain('1 rows change nothing');
    expect(text()).toContain('HALO-US');
    expect(text()).toContain('From the product: Global');
    expect(page.canApply()).toBe(true);
  });

  it('applies exactly what was previewed', async () => {
    const { send } = setup();
    await send(false, preview());

    const { form } = await send(true, preview({ applied: true, logId: 'l' }));

    expect(form.get('fingerprint')).toBe('stamp');
    expect(form.get('apply')).toBe('true');
    expect(form.get('mode')).toBe('Merge');
  });

  it('has nothing to apply when nothing changes or a row has a problem', async () => {
    const { page, text, send } = setup();
    await send(false, preview({ totalChanges: 0, productsToChange: 0, variantsToChange: 0, changes: [], unchangedRows: 3 }));
    expect(page.canApply()).toBe(false);
    expect(text()).toContain('Everything in this file is already in place');

    await send(false, preview({ errors: [{ row: 4, message: 'No variant found' }, { row: 0, message: 'Preview it again' }] }));
    expect(page.canApply()).toBe(false);
    expect(text()).toContain('Row 4: No variant found');
    expect(text()).not.toContain('Row 0');
  });

  it('shows a library change by its field', async () => {
    const { page, text, send } = setup();
    page.kind.set('definitions');

    const { url } = await send(false, preview({
      productsToChange: 0, variantsToChange: 0, filtersToUpdate: 1, totalChanges: 1,
      changes: [{ productId: '', productName: 'Region', filterKey: 'region', oldValues: 'yes', newValues: 'no', valueKey: 'us', field: 'ValueActive' }],
    }));

    expect(url).toBe('/api/v1/filters/import/definitions');
    expect(text()).toContain('0 filters are created and 1 updated');
    expect(text()).toContain('ValueActive');
    expect(page.canApply()).toBe(true);
  });

  it('offers only what the staff member may do', () => {
    const { host, text } = setup([P.Products.View]);
    text();
    expect(host.querySelector('input[type=file]')).toBeNull();
    expect(host.querySelector('[data-testid=export-definitions]')).toBeNull();
    expect(host.querySelector('[data-testid=export-products]')).not.toBeNull();
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/admin/catalog-history');
  });
});
