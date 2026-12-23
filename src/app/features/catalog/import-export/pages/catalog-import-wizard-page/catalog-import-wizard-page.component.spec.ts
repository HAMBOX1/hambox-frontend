import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { vi } from 'vitest';

import ar from '../../../../../../../public/assets/i18n/ar.json';
import en from '../../../../../../../public/assets/i18n/en.json';
import { PermissionService } from '../../../../../core/permissions/permission.service';
import { API_BASE_URL } from '../../../../../core/tokens/api-base-url.token';
import { CategoryApiService } from '../../../services/category-api.service';
import { CatalogImportRowResult, CatalogImportRowsDto, CatalogImportValidationReport } from '../../models/import-export.model';
import { CatalogImportExportApiService } from '../../services/catalog-import-export-api.service';
import { CatalogImportWizardPageComponent } from './catalog-import-wizard-page.component';

const row = (over: Partial<CatalogImportRowResult>): CatalogImportRowResult => ({
  rowNumber: 2, entityType: 'Product', label: 'Game', status: 'Updated', errors: [], fieldIssues: [], changes: [], ...over,
});

const report = (over: Partial<CatalogImportValidationReport> = {}): CatalogImportValidationReport => ({
  uploadId: 'u1', format: 'Xlsx', entityType: 'Products', newCount: 1, updatedCount: 2, duplicateCount: 3, invalidCount: 0,
  moveCount: 1, replaceCount: 0, skipCount: 0, warnings: [], rows: [row({})], fingerprint: 'stamp-1', ...over,
});

async function setup(validation: CatalogImportValidationReport, entity = 'Products', job: object = { status: 'Failed', errorMessage: 'x' }) {
  const api = {
    getImportLookups: vi.fn(() => of(null)),
    uploadImport: vi.fn(() => of({ id: 'u1' })),
    validateImport: vi.fn((..._: unknown[]) => of(validation)),
    executeImport: vi.fn((..._: unknown[]) => of('job-1')),
    getJob: vi.fn(() => of({ id: 'job-1', progressPercent: 0, ...job })),
    getImportRows: vi.fn((..._: unknown[]) => of({ items: [], totalCount: 0, counts: {} } as CatalogImportRowsDto)),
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
      { provide: PermissionService, useValue: { isOwner: () => true, hasPermission: () => true, hasAnyPermission: () => true } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ entity }) } } },
    ],
  });
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('en', en);
  translate.setTranslation('ar', ar);
  translate.use('en');
  const fixture = TestBed.createComponent(CatalogImportWizardPageComponent);
  const page = fixture.componentInstance as unknown as {
    facade: import('../../services/catalog-import-export.facade').CatalogImportExportFacade;
    correctionGroups: () => { value: string }[];
    createPath: (group: unknown) => Promise<void>;
    confirmMessage: () => string;
  };
  await page.facade.uploadAndValidate(new File(['x'], 'a.xlsx'));
  const show = () => { fixture.detectChanges(); return fixture.nativeElement as HTMLElement; };
  return { api, page, show, translate };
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

  it('is in Arabic from the first step to the last, and follows a change of language', async () => {
    const invalid = row({
      status: 'Invalid', errors: ['الفئة «x» غير موجودة.'], changes: [{ field: 'SortOrder', before: '1', after: '2' }],
      fieldIssues: [{ column: 'CategorySlug', value: 'x', issueType: 'UnknownCategory' }, { column: 'SKU', value: 'A', issueType: 'DuplicateSku' }],
    });
    const { page, show, translate } = await setup(report({ invalidCount: 1, removedCount: 1, rows: [invalid] }), 'Products', {
      status: 'Completed', resultFileName: 'a.xlsx', summary: { createdCount: 1, updatedCount: 2, skippedCount: 3, failedCount: 1, movedCount: 1, replacedCount: 1, removedCount: 1, errors: [], newVariantGroups: ['g'] },
    });
    translate.use('ar');
    // What has to be typed in a sheet, codes, and file endings stay as they are.
    const english = () => show().textContent!.replace(/Products|Collections|SKU|SortOrder|Operation|slug|HAMBOX|hambox|xlsx|xlsm|csv|Excel|\bx\b|\bg\b|Game/g, '').match(/[A-Za-z]{2,}/g);

    for (const step of ['upload', 'validate', 'strategy', 'execute'] as const) {
      page.facade.goToStep(step);
      expect(english(), step).toBeNull();
    }

    page.facade.goToStep('strategy');
    expect(show().querySelector('[data-testid=import-plan]')?.textContent).toContain('إنشاء 1، تحديث 2، نقل 1، إزالة 1 (3 بلا تغيير، 1 لن يُستورد بسبب أخطاء)');
    await page.facade.executeImport();
    await vi.waitFor(() => expect(page.facade.importState().step).toBe('summary'));
    expect(english(), 'summary').toBeNull();

    translate.use('en');
    expect(show().textContent).toContain('1 created');
    page.facade.ngOnDestroy();
  });

  it('says that an import can be taken back, but that stock codes can not', async () => {
    const products = await setup(report());
    expect(products.page.confirmMessage()).toBe('This import will create 1, update 2, move 1 (3 unchanged). You can undo it from Change History.');

    TestBed.resetTestingModule();
    const codes = await setup(report({ entityType: 'Codes' }), 'Codes');
    expect(codes.page.confirmMessage()).toContain('cannot be taken back');
  });

  it('shows what became of each row', async () => {
    const { api, page, show } = await setup(report(), 'Products', { status: 'Completed', resultFileName: 'a.xlsx', summary: { createdCount: 1, updatedCount: 0, skippedCount: 0, failedCount: 1, errors: ['x'] } });
    api.getImportRows.mockImplementation(() => of({
      items: [
        { rowNumber: 2, entityType: 'Product', label: 'New game', outcome: 'Created', reference: 'P-1234ABCD', productId: 'p1', messages: [] },
        { rowNumber: 3, entityType: 'Product', label: 'Bad', outcome: 'Failed', reference: null, productId: null, messages: ["Category 'x' was not found."] },
      ],
      totalCount: 2, counts: { Created: 1, Failed: 1 },
    }));
    await page.facade.executeImport();
    await vi.waitFor(() => expect(show().querySelectorAll('app-import-row-results tbody tr').length).toBe(2));

    const results = show().querySelector('app-import-row-results')!;
    expect(results.querySelector('a')?.getAttribute('href')).toBe('/admin/products/p1/edit');
    expect(results.textContent).toContain("Category 'x' was not found.");

    results.querySelector<HTMLButtonElement>('[data-outcome=Failed]')!.click();
    expect(api.getImportRows.mock.lastCall).toEqual(['job-1', 'Failed', 1, 20]);
    show();
    await new Promise((done) => setTimeout(done));
    expect(api.getImportRows.mock.lastCall, 'the choice stays').toEqual(['job-1', 'Failed', 1, 20]);
    expect(show().querySelector('[data-outcome=Failed]')?.getAttribute('aria-pressed')).toBe('true');
    page.facade.ngOnDestroy();
  });
});
