import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { ApiError } from '../../../core/models/api-error.model';
import { API_BASE_URL } from '../../../core/tokens/api-base-url.token';
import { PermissionService } from '../../../core/permissions/permission.service';
import { StructurePageComponent } from './structure-page.component';
import { StructureEdit, StructureForm, StructurePlan, StructureRow } from './structure.model';
import { StructureService } from './structure.service';

const row = (over: Partial<StructureRow> = {}): StructureRow => ({
  variantId: 'v1', sku: 'SKU-1', status: 'Active', fromProductId: 'p1', fromName: 'Old', toName: 'New', nameEnBefore: 'Old - 10', nameEnAfter: 'New - 10',
  nameArBefore: '', nameArAfter: '', priceBefore: 5, priceAfter: 5, optionsBefore: [],
  optionsAfter: [{ group: 'amount', groupName: 'Amount', value: '10', label: '10' }], keptFields: [], liveBefore: true, liveAfter: true, blocked: false, notes: [], ...over,
});
const plan = (over: Partial<StructurePlan> = {}): StructurePlan => ({
  fingerprint: 'F1', blockedCount: 0, rows: [row()], parents: [], groups: [{ key: 'amount', name: 'Amount', options: [] }], ...over,
});

interface Page {
  kinds: string[];
  setForm(change: Partial<StructureForm>): void;
  setOption(row: StructureRow, group: string, value: string): void;
  setEdit(id: string, change: StructureEdit): void;
  newGroup: { set(v: string): void };
  addGroup(): void;
  groups(): { key: string }[];
  check(): Promise<void>;
  ask(): void;
  run(): Promise<void>;
  canCheck(): boolean;
  canRun(): boolean;
  confirming(): boolean;
  result(): unknown;
  error(): string | null;
}

describe('StructurePageComponent', () => {
  const api = { target: null as unknown, preview: vi.fn(), run: vi.fn() };
  let allowed: (permission: string) => boolean;
  let fixture: ComponentFixture<StructurePageComponent>;

  function create(): Page {
    fixture = TestBed.createComponent(StructurePageComponent);
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Page;
  }

  beforeEach(() => {
    vi.resetAllMocks();
    allowed = () => true;
    api.target = { variantIds: ['v1'], returnUrl: '/admin/products/p1/edit' };
    api.preview.mockReturnValue(of(plan()));
    api.run.mockReturnValue(of({ productIds: ['n1'], movedCount: 1, operationId: 'op' }));
    TestBed.configureTestingModule({
      imports: [StructurePageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        { provide: API_BASE_URL, useValue: '' },
        provideTranslateService(),
        { provide: StructureService, useValue: api },
        { provide: PermissionService, useValue: { hasPermission: (p: string) => allowed(p), isOwner: () => false, hasAnyPermission: () => true } },
      ],
    });
  });

  it('moves nothing until the preview was seen and confirmed, then runs exactly that preview', async () => {
    const page = create();
    expect(page.canRun()).toBe(false);
    await page.check();
    page.ask();
    expect(page.confirming()).toBe(true);
    expect(api.run).not.toHaveBeenCalled();
    await page.run();
    const body = { target: 'Separate', items: [{ variantId: 'v1' }], keepContent: true, archiveEmptied: false, keepLive: false };
    expect(api.preview).toHaveBeenCalledWith(body);
    expect(api.run).toHaveBeenCalledWith(body, 'F1');
    expect(page.result()).toMatchObject({ operationId: 'op' });
  });

  it('needs a new preview after any edit', async () => {
    const page = create();
    await page.check();
    expect(page.canRun()).toBe(true);
    page.setEdit('v1', { nameEn: 'Card 10' });
    expect(page.canRun()).toBe(false);
    await page.check();
    expect(api.preview.mock.lastCall![0].items).toEqual([{ variantId: 'v1', nameEn: 'Card 10' }]);
    expect(page.canRun()).toBe(true);
  });

  it('does not run while something is blocked', async () => {
    api.preview.mockReturnValue(of(plan({ blockedCount: 1, rows: [row({ blocked: true })] })));
    const page = create();
    await page.check();
    page.ask();
    await page.run();
    expect(page.confirming()).toBe(false);
    expect(api.run).not.toHaveBeenCalled();
  });

  it('sends the whole set of options when one is typed, new groups included', async () => {
    const page = create();
    page.setForm({ kind: 'Existing' });
    expect(page.canCheck()).toBe(false);
    page.setForm({ targetProductId: 'p2' });
    await page.check();
    page.newGroup.set('Region');
    page.addGroup();
    page.newGroup.set('amount');
    page.addGroup();
    expect(page.groups().map((g) => g.key)).toEqual(['amount', 'Region']);
    page.setOption(row(), 'Region', ' US ');
    await page.check();
    expect(api.preview.mock.lastCall![0]).toMatchObject({
      target: 'Existing', targetProductId: 'p2',
      items: [{ variantId: 'v1', options: [{ group: 'amount', value: '10' }, { group: 'Region', value: 'US' }] }],
    });
  });

  it('goes on with a new group under the key the server gave it', async () => {
    const page = create();
    page.setForm({ kind: 'New', nameEn: 'Cards' });
    await page.check();
    page.newGroup.set('Region');
    page.addGroup();
    page.setOption(row(), 'Region', 'US');
    const known = row({ optionsAfter: [...row().optionsAfter, { group: 'region', groupName: 'Region', value: 'us', label: 'US' }] });
    api.preview.mockReturnValue(of(plan({ rows: [known], groups: [{ key: 'amount', name: 'Amount', options: [] }, { key: 'region', name: 'Region', options: [] }] })));
    await page.check();
    expect(page.groups().map((g) => g.key)).toEqual(['amount', 'region']);
    // The server ties a run to the very request that was previewed.
    await page.run();
    expect(api.run.mock.lastCall![0]).toEqual(api.preview.mock.lastCall![0]);
    page.setOption(known, 'region', 'EU');
    await page.check();
    expect(api.preview.mock.lastCall![0].items).toEqual([{ variantId: 'v1', options: [{ group: 'amount', value: '10' }, { group: 'region', value: 'EU' }] }]);
  });

  it('groups whole products under one, and never offers to split them', async () => {
    api.target = { productIds: ['p1', 'p2'], products: [{ id: 'p1', name: 'A' }, { id: 'p2', name: 'B' }], returnUrl: '/admin/products' };
    const page = create();
    expect(page.kinds).toEqual(['Existing', 'New']);
    page.setForm({ targetProductId: 'p1' });
    await page.check();
    expect(api.preview.mock.lastCall![0]).toMatchObject({ target: 'Existing', targetProductId: 'p1', productIds: ['p1', 'p2'], items: [] });
  });

  it('forgets what was typed when the destination changes', async () => {
    const page = create();
    await page.check();
    page.setEdit('v1', { nameEn: 'Card 10' });
    page.setForm({ kind: 'New', nameEn: 'Cards' });
    await page.check();
    expect(api.preview.mock.lastCall![0]).toMatchObject({ target: 'New', newParent: { nameEn: 'Cards' }, items: [{ variantId: 'v1' }] });
  });

  it('says what the server says when it refuses, and does not claim nothing happened when it never answered', async () => {
    const page = create();
    await page.check();
    api.run.mockReturnValue(throwError(() => new ApiError('Someone changed one of these products.', { status: 400, code: 'Structure.Blocked' })));
    await page.run();
    expect(page.error()).toBe('Someone changed one of these products.');
    expect(page.canRun()).toBe(false);
    await page.check();
    api.run.mockReturnValue(throwError(() => new ApiError('x', { status: 0, code: 'Http.0' })));
    await page.run();
    expect(page.error()).toBe('ADMIN.CATALOG_STRUCTURE.UNKNOWN');
  });

  it('needs both permissions', () => {
    allowed = (p) => !p.toLowerCase().includes('inventory');
    create();
    expect(fixture.nativeElement.textContent).toContain('ADMIN.CATALOG_STRUCTURE.NOT_ALLOWED');
  });
});
