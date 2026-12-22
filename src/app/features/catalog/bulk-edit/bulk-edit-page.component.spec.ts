import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { ApiError } from '../../../core/models/api-error.model';
import { PermissionService } from '../../../core/permissions/permission.service';
import { CollectionApiService } from '../services/collection-api.service';
import { FilterLibraryApiService } from '../services/filter-library-api.service';
import { BulkEditPageComponent } from './bulk-edit-page.component';
import { BULK_EDIT_FIELDS, BulkEditDraft, BulkEditPlan, actionsFor, isComplete, toChange } from './bulk-edit.model';
import { BulkEditService } from './bulk-edit.service';

const plan = (over: Partial<BulkEditPlan> = {}): BulkEditPlan => ({
  fingerprint: 'F1', productCount: 2, variantCount: 0, liveCount: 0, changedCount: 2, dependentCount: 0, unchangedCount: 0,
  skippedCount: 0, blockedCount: 0, notApplicable: [], rows: [], ...over,
});
const draft = (over: Partial<BulkEditDraft>): BulkEditDraft => ({
  uid: 1, field: 'price', action: 'Set', amount: null, text: '', key: '', values: [], startsOn: '', endsOn: '', rounding: 'Cents', ...over,
});

interface Page {
  add(field: string): void;
  edit(uid: number, change: Partial<BulkEditDraft>): void;
  setScope(scope: string): void;
  check(): Promise<void>;
  ask(): void;
  start(): Promise<void>;
  canCheck(): boolean;
  canRun(): boolean;
  confirming(): boolean;
  drafts(): BulkEditDraft[];
  plan(): BulkEditPlan | null;
  run(): unknown;
  error(): string | null;
  scopes(): string[];
  fieldGroups(): { items: { value: string }[] }[];
  skipBlocked: { set(v: boolean): void };
}

describe('BulkEditPageComponent', () => {
  const api = { target: null as unknown, preview: vi.fn(), previewFile: vi.fn(), start: vi.fn(), run: vi.fn(), report: vi.fn() };
  let allowed: (permission: string) => boolean;

  async function create(): Promise<Page> {
    const fixture = TestBed.createComponent(BulkEditPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.componentInstance as unknown as Page;
  }

  beforeEach(() => {
    vi.resetAllMocks();
    allowed = () => true;
    api.target = { selection: { productIds: ['a', 'b'], selectAllMatching: false }, count: 2, scope: 'Products', returnUrl: '/admin/products' };
    api.preview.mockReturnValue(of(plan()));
    api.start.mockReturnValue(of('run-1'));
    api.run.mockReturnValue(of({ id: 'run-1', status: 'Completed', error: null, changedCount: 2, unchangedCount: 0, skippedCount: 0, operationId: 'op' }));
    TestBed.configureTestingModule({
      imports: [BulkEditPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideTranslateService(),
        { provide: BulkEditService, useValue: api },
        { provide: CollectionApiService, useValue: { getCollections: () => of({ items: [] }) } },
        { provide: FilterLibraryApiService, useValue: { list: () => of([]) } },
        { provide: PermissionService, useValue: { hasPermission: (p: string) => allowed(p), isOwner: () => false, hasAnyPermission: () => true } },
      ],
    });
  });

  it('runs exactly what was previewed, with its fingerprint', async () => {
    const page = await create();
    page.add('price');
    expect(page.canCheck()).toBe(false);
    page.edit(1, { amount: 10 });
    await page.check();
    expect(api.start).not.toHaveBeenCalled();
    page.ask();
    await vi.waitFor(() => expect(page.run()).toMatchObject({ operationId: 'op' }));
    const body = {
      selection: { productIds: ['a', 'b'], selectAllMatching: false }, scope: 'Products', includeArchived: false, skipBlocked: false,
      changes: [{ field: 'price', action: 'IncreasePercent', amount: 10, rounding: 'Cents' }],
    };
    expect(api.preview).toHaveBeenCalledWith(body);
    expect(api.start).toHaveBeenCalledWith(body, 'F1');
  });

  it('says in its own words why the server refused', async () => {
    const page = await create();
    TestBed.inject(TranslateService).setTranslation('en', { ADMIN: { CATALOG_BULK_EDIT: { ERRORS: { Stale: 'Preview it again.' } } } });
    TestBed.inject(TranslateService).use('en');
    page.add('price');
    page.edit(1, { amount: 10 });
    api.preview.mockReturnValue(throwError(() => new ApiError('The catalog changed.', { status: 400, code: 'BulkEdit.Stale' })));
    await page.check();
    expect(page.error()).toBe('Preview it again.');
    api.preview.mockReturnValue(throwError(() => new ApiError("'x' is not a category.", { status: 400, code: 'BulkEdit.Invalid' })));
    await page.check();
    expect(page.error()).toBe("'x' is not a category.");
  });

  it('lets variants have their own content or follow the product again', () => {
    for (const field of ['name', 'descriptionEn', 'category', 'additionalCategories', 'internalCategories', 'filter', 'maxPerOrder', 'eliteExempt']) {
      expect(actionsFor(field, 'Variants')).toContain('Inherit');
      expect(actionsFor(field, 'Products')).not.toContain('Inherit');
    }
    const follow = draft({ field: 'filter', action: 'Inherit' });
    expect(isComplete(follow)).toBe(false);
    expect(toChange({ ...follow, key: 'region' })).toEqual({ field: 'filter', action: 'Inherit', key: 'region' });
    expect(isComplete(draft({ field: 'maxPerOrder', action: 'Inherit' }))).toBe(true);
  });

  it('forgets the preview as soon as the form changes', async () => {
    const page = await create();
    page.add('sortOrder');
    page.edit(1, { amount: 1 });
    await page.check();
    expect(page.canRun()).toBe(true);
    page.edit(1, { amount: 2 });
    expect(page.plan()).toBeNull();
    expect(page.canRun()).toBe(false);
  });

  it('asks first when something live is in the selection', async () => {
    api.preview.mockReturnValue(of(plan({ liveCount: 1 })));
    const page = await create();
    page.add('sortOrder');
    page.edit(1, { amount: 1 });
    await page.check();
    page.ask();
    expect(page.confirming()).toBe(true);
    expect(api.start).not.toHaveBeenCalled();
    await page.start();
    expect(api.start).toHaveBeenCalledTimes(1);
  });

  it('leaves out blocked records only when told to', async () => {
    api.preview.mockReturnValue(of(plan({ blockedCount: 1 })));
    const page = await create();
    page.add('sortOrder');
    page.edit(1, { amount: 1 });
    await page.check();
    expect(page.canRun()).toBe(false);
    page.skipBlocked.set(true);
    await page.start();
    expect(api.start.mock.calls[0][0]).toMatchObject({ skipBlocked: true });
  });

  it('does not claim nothing happened when contact is lost after the start', async () => {
    api.run.mockReturnValue(throwError(() => new Error('offline')));
    const page = await create();
    page.add('sortOrder');
    page.edit(1, { amount: 1 });
    await page.check();
    await page.start();
    expect(page.error()).toBe('ADMIN.CATALOG_BULK_EDIT.UNKNOWN');
    expect(page.plan()).toBeNull();
  });

  it('drops fields the new scope does not have', async () => {
    const page = await create();
    page.add('badge');
    page.add('status');
    page.edit(2, { action: 'Restore' });
    page.setScope('Variants');
    expect(page.drafts().map((d) => [d.field, d.action])).toEqual([['status', 'Activate']]);
  });

  it('offers only what the admin may change', async () => {
    allowed = (p) => p === 'Catalog.Inventory.Edit';
    const page = await create();
    expect(page.scopes()).toEqual(['Variants']);
    const offered = page.fieldGroups().flatMap((g) => g.items.map((i) => i.value));
    expect(offered).toContain('salePrice');
    expect(offered).not.toContain('costPrice');
    expect(offered).not.toContain('badge');
  });

  it('has nothing to show without a selection', async () => {
    api.target = null;
    const page = await create();
    expect(page.canRun()).toBe(false);
  });
});

describe('bulk edit fields', () => {
  it('gives every field an action in at least one scope', () => {
    for (const field of BULK_EDIT_FIELDS) {
      expect(actionsFor(field.id, 'Both').length).toBeGreaterThan(0);
    }
  });

  it('knows when a field is filled in', () => {
    expect(isComplete(draft({ amount: 0 }))).toBe(false);
    expect(isComplete(draft({ field: 'comparePrice', amount: 0 }))).toBe(true);
    expect(isComplete(draft({ field: 'price', action: 'Inherit' }))).toBe(true);
    expect(isComplete(draft({ field: 'maxPerOrder', amount: 0 }))).toBe(false);
    expect(isComplete(draft({ field: 'internalCategories', action: 'Add' }))).toBe(false);
    expect(isComplete(draft({ field: 'internalCategories', action: 'Replace' }))).toBe(true);
    expect(isComplete(draft({ field: 'salePrice', amount: 5, startsOn: '2026-12-25T10:00', endsOn: '2026-12-24T10:00' }))).toBe(false);
  });

  it('sends only what the action uses', () => {
    expect(toChange(draft({ field: 'badge', action: 'Clear', values: ['x', ''] }))).toEqual({ field: 'badge', action: 'Clear' });
    expect(toChange(draft({ amount: 3, text: 'left over' }))).toEqual({ field: 'price', action: 'Set', amount: 3 });
    expect(toChange(draft({ field: 'name', action: 'Replace', key: 'Old', text: '' }))).toEqual({ field: 'name', action: 'Replace', key: 'Old', text: '' });
  });
});
