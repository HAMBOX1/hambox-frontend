import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { PermissionService } from '../../../../../core/permissions/permission.service';
import { CatalogHistoryApiService } from '../../catalog-history-api.service';
import { CatalogRestorePlanDto } from '../../catalog-history.model';
import { CatalogChangePageComponent } from './catalog-change-page.component';

const operation = {
  id: 'op', source: 'Import', name: 'CatalogImport', userName: 'Admin', occurredOnUtc: '2026-12-22T00:00:00Z', packageJobId: 'job',
  fileName: 'a.xlsx', restoredOperationId: null, wasRestored: false, createdCount: 0, updatedCount: 2, deletedCount: 0, recordCount: 2, records: [],
};
const change = (id: number, root: string) => ({
  id, rootType: 'Product', rootId: root, rootLabel: root, entityType: 'ProductVariant', label: `v${id}`, kind: 'Updated',
  fields: [{ name: 'PriceOverride', before: '1', after: '2' }],
});
const plan = (over: Partial<CatalogRestorePlanDto> = {}): CatalogRestorePlanDto => ({
  fingerprint: 'F1', updateCount: 2, removeCount: 0, bringBackCount: 0, nothingCount: 0, blockedCount: 0, restoreCount: 2, rows: [], ...over,
});

interface Page {
  open(): void;
  toggle(key: string): void;
  restore(): Promise<void>;
  canRun(): boolean;
  records(): { key: string; changes: unknown[] }[];
  skipBlocked: { set(v: boolean): void };
  restoreError(): string | null;
  run(): unknown;
}

describe('CatalogChangePageComponent', () => {
  const api = { get: vi.fn(), changes: vi.fn(), preview: vi.fn(), restore: vi.fn(), run: vi.fn() };

  async function create(): Promise<Page> {
    const fixture = TestBed.createComponent(CatalogChangePageComponent);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Page;
  }

  beforeEach(() => {
    vi.resetAllMocks();
    api.get.mockReturnValue(of(operation));
    api.changes.mockReturnValue(of({ items: [change(1, 'a'), change(2, 'a'), change(3, 'b')], pageNumber: 1, pageSize: 50, totalCount: 3 }));
    api.preview.mockReturnValue(of(plan()));
    api.restore.mockReturnValue(of('run-1'));
    api.run.mockReturnValue(of({ id: 'run-1', status: 'Completed', error: null, restoredCount: 2, skippedCount: 0, resultOperationId: 'op2' }));
    TestBed.configureTestingModule({
      imports: [CatalogChangePageComponent],
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: CatalogHistoryApiService, useValue: api },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'op' })) } },
        { provide: PermissionService, useValue: { isOwner: () => true, hasAnyPermission: () => true } },
      ],
    });
  });

  it('puts the changes under the record they belong to', async () => {
    const page = await create();
    expect(page.records().map((r) => [r.key, r.changes.length])).toEqual([['Product:a', 2], ['Product:b', 1]]);
  });

  it('restores only after a check, with the fingerprint of that check and the chosen records', async () => {
    const page = await create();
    expect(page.canRun()).toBe(false);
    page.toggle('Product:b');
    page.open();
    await vi.waitFor(() => expect(page.canRun()).toBe(true));
    expect(api.restore).not.toHaveBeenCalled();
    await page.restore();
    expect(api.restore).toHaveBeenCalledWith('op', { scope: 'Operation', skipBlocked: false, roots: ['Product:b'], fingerprint: 'F1' });
    expect(page.run()).toMatchObject({ resultOperationId: 'op2' });
  });

  it('asks before leaving out what is blocked', async () => {
    api.preview.mockReturnValue(of(plan({ blockedCount: 1 })));
    const page = await create();
    page.open();
    await vi.waitFor(() => expect(api.preview).toHaveBeenCalled());
    await Promise.resolve();
    expect(page.canRun()).toBe(false);
    page.skipBlocked.set(true);
    await vi.waitFor(() => expect(page.canRun()).toBe(true));
  });

  it('shows a failed or lost run as an error, never as done', async () => {
    const page = await create();
    page.open();
    await vi.waitFor(() => expect(page.canRun()).toBe(true));
    api.run.mockReturnValue(of({ id: 'run-1', status: 'Failed', error: 'It was deleted later.', restoredCount: 0, skippedCount: 0, resultOperationId: null }));
    await page.restore();
    expect(page.restoreError()).toContain('DELETED_LATER');
    expect(page.canRun()).toBe(false);

    page.open();
    await vi.waitFor(() => expect(page.canRun()).toBe(true));
    api.run.mockReturnValue(throwError(() => new Error('offline')));
    await page.restore();
    expect(page.restoreError()).toContain('RESTORE_UNKNOWN');
    expect(page.run()).toBeNull();
  });
});
