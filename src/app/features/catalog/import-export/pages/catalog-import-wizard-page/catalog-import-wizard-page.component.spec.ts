import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { API_BASE_URL } from '../../../../../core/tokens/api-base-url.token';
import { CategoryApiService } from '../../../services/category-api.service';
import { CatalogImportRowResult, CatalogImportValidationReport } from '../../models/import-export.model';
import { CatalogImportExportApiService } from '../../services/catalog-import-export-api.service';
import { CatalogImportWizardPageComponent } from './catalog-import-wizard-page.component';

const row = (over: Partial<CatalogImportRowResult>): CatalogImportRowResult => ({
  rowNumber: 2, entityType: 'Product', label: 'Game', status: 'Updated', errors: [], fieldIssues: [], changes: [], ...over,
});

const report = (over: Partial<CatalogImportValidationReport> = {}): CatalogImportValidationReport => ({
  uploadId: 'u1', format: 'Xlsx', entityType: 'Products', newCount: 1, updatedCount: 2, duplicateCount: 3, invalidCount: 0,
  moveCount: 1, replaceCount: 0, skipCount: 0, warnings: [], rows: [row({})], fingerprint: 'stamp-1', ...over,
});

async function setup(validation: CatalogImportValidationReport, entity = 'Products') {
  const api = {
    getImportLookups: vi.fn(() => of(null)),
    uploadImport: vi.fn(() => of({ id: 'u1' })),
    validateImport: vi.fn((..._: unknown[]) => of(validation)),
    executeImport: vi.fn((..._: unknown[]) => of('job-1')),
    getJob: vi.fn(() => of({ id: 'job-1', status: 'Failed', errorMessage: 'x', progressPercent: 0 })),
  };
  TestBed.configureTestingModule({
    imports: [CatalogImportWizardPageComponent],
    providers: [
      provideRouter([]),
      provideTranslateService(),
      provideHttpClient(),
      { provide: API_BASE_URL, useValue: '' },
      { provide: CatalogImportExportApiService, useValue: api },
      { provide: CategoryApiService, useValue: {} },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ entity }) } } },
    ],
  });
  const fixture = TestBed.createComponent(CatalogImportWizardPageComponent);
  const page = fixture.componentInstance as unknown as {
    facade: import('../../services/catalog-import-export.facade').CatalogImportExportFacade;
    correctionGroups: () => { value: string }[];
    createPath: (group: unknown) => Promise<void>;
  };
  await page.facade.uploadAndValidate(new File(['x'], 'a.xlsx'));
  const show = () => { fixture.detectChanges(); return fixture.nativeElement as HTMLElement; };
  return { api, page, show };
}

describe('CatalogImportWizardPageComponent', () => {
  it('previews and runs with the same mode, strategy and stamp', async () => {
    const { api, page } = await setup(report());
    await page.facade.setMode('UpdateOnly');
    await page.facade.setStrategy('Skip');
    expect(api.validateImport.mock.lastCall?.slice(5)).toEqual(['UpdateOnly', 'Skip']);

    await page.facade.executeImport();
    expect(api.executeImport.mock.lastCall?.[1]).toBe('Skip');
    expect(api.executeImport.mock.lastCall?.slice(7)).toEqual(['UpdateOnly', false, 'stamp-1']);
    page.facade.ngOnDestroy();
  });

  it('says what will happen before running', async () => {
    const { page, show } = await setup(report());
    page.facade.goToStep('strategy');
    expect(show().querySelector('[data-testid=import-plan]')?.textContent).toContain('create 1, update 2, move 1 (3 unchanged)');
  });

  it('does not run a file with errors until importing only the valid rows is approved', async () => {
    const { page, show } = await setup(report({ invalidCount: 1 }));
    page.facade.goToStep('strategy');
    const button = () => show().querySelector<HTMLButtonElement>('[data-testid=execute-import]')!;
    expect(button().disabled).toBe(true);

    page.facade.setAllowPartial(true);
    expect(button().disabled).toBe(false);

    // Any new check withdraws the approval: the rows it covered may be different ones now.
    await page.facade.runValidation();
    expect(button().disabled).toBe(true);
  });

  it('runs a filter lists file whole or not at all, and shows what it removes', async () => {
    const lists = report({ entityType: 'FilterLists', newCount: 0, moveCount: 0, removedCount: 2, invalidCount: 1, rows: [row({ entityType: 'FilterList', status: 'Removed' })] });
    const { page, show } = await setup(lists, 'FilterLists');
    page.facade.goToStep('validate');
    expect(show().textContent).toContain('2 removed');

    page.facade.goToStep('strategy');
    expect(show().querySelector('[data-testid=import-plan]')?.textContent).toContain('update 2, remove 2 (3 unchanged');
    expect(show().querySelector('[data-testid=allow-partial]')).toBeNull();
    expect(show().querySelector('[inputId=mode-UpdateOnly], #mode-UpdateOnly, #strategy-Rename')).toBeNull();
  });

  it('offers a correction only where the server can apply one', async () => {
    const { page } = await setup(report({
      rows: [
        row({ status: 'Invalid', fieldIssues: [{ column: 'CategorySlug', value: 'Xbox > New', issueType: 'UnknownCategory' }] }),
        row({ status: 'Invalid', fieldIssues: [{ column: 'SKU', value: 'A', issueType: 'DuplicateSku' }] }),
        row({ entityType: 'Variant', status: 'Invalid', fieldIssues: [{ column: 'SelectedOptionPairs', value: 'Region=Indai', issueType: 'UnknownVariantOption' }] }),
      ],
    }));
    expect(page.correctionGroups().map((g) => g.value)).toEqual(['Xbox > New', 'Region=Indai']);
  });

  it('approves creating the missing levels of a category path', async () => {
    const { api, page } = await setup(report());
    await page.createPath({ entityType: 'Product', column: 'CategorySlug', value: 'Xbox > New', issueType: 'UnknownCategory', count: 1 });
    expect(api.validateImport.mock.lastCall?.[3]).toEqual([
      { entityType: 'Product', column: 'CategorySlug', fromValue: 'Xbox > New', toValue: 'Xbox > New', createNew: true },
    ]);
  });
});
