import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { ApiError } from '../../../../core/models/api-error.model';
import { API_BASE_URL } from '../../../../core/tokens/api-base-url.token';
import { CollectionApiService } from '../../services/collection-api.service';
import { FilterLibraryApiService } from '../../services/filter-library-api.service';
import { InventoryApiService } from '../../services/inventory-api.service';
import { VariantContentDialogComponent } from './variant-content-dialog.component';
import { VariantContent } from './variant-content.model';

const NOTHING: VariantContent = {
  nameEn: null, nameAr: null, descriptionEn: null, descriptionAr: null, additionalDescriptionAr: null, imageUrl: null,
  categoryId: null, categoryIds: null, collectionIds: null, filters: {}, limits: null,
};
const PRODUCT: VariantContent = {
  ...NOTHING, nameEn: 'Card - 10', nameAr: 'بطاقة - ١٠', descriptionEn: 'About', categoryId: 'c1', categoryIds: ['c2'], collectionIds: ['i1'],
  filters: { region: ['us'] }, limits: { maxPerOrder: 3, maxPerCustomerPerDay: null, requiresManualReview: true, exemptMembers: false },
};

describe('VariantContentDialogComponent', () => {
  const api = { getVariantContent: vi.fn(), setVariantContent: vi.fn() };
  let fixture: ComponentFixture<VariantContentDialogComponent>;

  async function open(own: Partial<VariantContent> = {}): Promise<void> {
    api.getVariantContent.mockReturnValue(of({ variantId: 'v1', productId: 'p1', sku: 'SKU-1', own: { ...NOTHING, ...own }, inherited: PRODUCT }));
    fixture = TestBed.createComponent(VariantContentDialogComponent);
    fixture.componentRef.setInput('variantId', 'v1');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(box('nameEn')).toBeTruthy();
    });
  }
  const box = (field: string) => document.querySelector<HTMLInputElement>(`[data-own="${field}"]`)!;
  function tick(field: string): void {
    box(field).click();
    fixture.detectChanges();
  }
  async function save(): Promise<VariantContent> {
    await (fixture.componentInstance as unknown as { save(): Promise<void> }).save();
    return api.setVariantContent.mock.lastCall![1];
  }

  beforeEach(() => {
    vi.resetAllMocks();
    api.setVariantContent.mockReturnValue(of(undefined));
    TestBed.configureTestingModule({
      imports: [VariantContentDialogComponent],
      providers: [
        provideHttpClient(),
        { provide: API_BASE_URL, useValue: '' },
        provideTranslateService(),
        { provide: InventoryApiService, useValue: api },
        { provide: CollectionApiService, useValue: { getCollections: () => of({ items: [{ id: 'i1', name: 'Gift' }] }) } },
        {
          provide: FilterLibraryApiService,
          useValue: { list: () => of([{ id: 'f1', key: 'region', nameEn: 'Region', isMultiSelect: true, values: [{ value: 'us', labelEn: 'United States' }] }]) },
        },
      ],
    });
  });
  afterEach(() => fixture.destroy());

  it('follows the product everywhere until something is ticked, and saves exactly that', async () => {
    await open();
    expect(document.body.textContent).toContain('Card - 10');
    expect(document.body.textContent).toContain('United States');
    expect(await save()).toEqual(NOTHING);
  });

  it("starts an own value from the product's current one", async () => {
    await open();
    ['nameEn', 'categoryIds', 'filter:region', 'limits'].forEach(tick);
    expect(await save()).toEqual({
      ...NOTHING, nameEn: 'Card - 10', categoryIds: ['c2'], filters: { region: ['us'] }, limits: PRODUCT.limits,
    });
  });

  it('goes back to following the product when unticked', async () => {
    await open({ nameEn: 'Mine', collectionIds: [], filters: { region: [] } });
    ['nameEn', 'collectionIds', 'filter:region'].forEach(tick);
    expect(await save()).toEqual(NOTHING);
  });

  it('stays open and says why when the server refuses', async () => {
    await open();
    const saved = vi.fn();
    fixture.componentInstance.saved.subscribe(saved);
    api.setVariantContent.mockReturnValue(throwError(() => new ApiError("The picture's address is not valid.", { status: 400, code: 'Inventory.InvalidVariantContent' })));
    await save();
    fixture.detectChanges();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("The picture's address is not valid.");
    expect(saved).not.toHaveBeenCalled();
  });
});
