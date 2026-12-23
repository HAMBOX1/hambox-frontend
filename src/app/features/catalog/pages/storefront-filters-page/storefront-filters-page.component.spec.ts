import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';

import ar from '../../../../../../public/assets/i18n/ar.json';
import en from '../../../../../../public/assets/i18n/en.json';
import { PermissionService } from '../../../../core/permissions/permission.service';
import { API_BASE_URL } from '../../../../core/tokens/api-base-url.token';
import { FilterLibraryComponent } from '../../components/filter-library/filter-library.component';
import { FilterPreviewComponent } from '../../components/filter-preview/filter-preview.component';
import { StorefrontFiltersPageComponent } from './storefront-filters-page.component';

const PARENT = '11111111-1111-1111-1111-111111111111';
const CHILD = '22222222-2222-2222-2222-222222222222';
const item = { groupKey: 'g', defaultName: 'نوع', displayNameEn: null, displayNameAr: null, isVisible: true, productCount: 5, publishedCount: 2, dependsOnGroupKey: 'p', dependsOnValues: [] };

function open<T>(component: Type<T>, lang: 'en' | 'ar') {
  TestBed.configureTestingModule({
    imports: [component],
    providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideTranslateService(), MessageService,
      { provide: API_BASE_URL, useValue: '' },
      { provide: PermissionService, useValue: { isOwner: () => true, hasPermission: () => true, hasAnyPermission: () => true } },
    ],
  });
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('en', en);
  translate.setTranslation('ar', ar);
  translate.use(lang);
  const fixture = TestBed.createComponent(component);
  const http = TestBed.inject(HttpTestingController);
  const settle = async (answer: (url: string) => unknown) => {
    for (let i = 0; i < 6; i++) {
      fixture.detectChanges();
      http.match(() => true).forEach((r) => r.flush(answer(r.request.url) as object));
      await fixture.whenStable();
    }
    fixture.detectChanges();
  };
  const host = fixture.nativeElement as HTMLElement;
  return { fixture, settle, text: () => host.textContent!.replace(/\s+/g, ' '), host };
}

const categories = [{ id: PARENT, nameEn: 'ألعاب', nameAr: 'ألعاب', slug: 'a', parentId: null, children: [{ id: CHILD, nameEn: 'فرعي', nameAr: 'فرعي', slug: 'b', parentId: PARENT, children: [] }] }];
const answer = (own: boolean) => (url: string) =>
  url.includes('history') ? [{ id: 'v', action: 'Saved', itemCount: 3, changedBy: null, changedOnUtc: '2026-12-20T10:00:00Z' }]
  : url.includes('filter') ? { categoryId: CHILD, hasOwnList: own, inheritedFromCategoryId: own ? null : PARENT, inheritedFromDefault: false, items: [item], availableGroups: [], groupValues: [] }
  : categories;
/** Two English words in a row: a sentence nobody translated. */
const english = /[A-Za-z]{2,} [A-Za-z]{2,}/;

describe('StorefrontFiltersPageComponent', () => {
  it('says whose list a category uses and whose products the counts cover', async () => {
    const page = open(StorefrontFiltersPageComponent, 'en');
    await page.settle(answer(false));
    expect(page.text()).toContain('5 products in the whole catalog, 2 published');

    [...page.host.querySelectorAll<HTMLButtonElement>('.store-filters__node')].at(-1)!.click();
    await page.settle(answer(false));

    expect(page.text()).toContain('5 products here and in sub-categories, 2 published');
    expect(page.text()).toContain('it uses the list of “ألعاب”');
  });

  it('offers the Excel actions of the lists on their tab only', async () => {
    const page = open(StorefrontFiltersPageComponent, 'en');
    await page.settle(answer(true));
    const labels = () => [...page.host.querySelectorAll('app-catalog-sheet-actions button')].map((b) => b.getAttribute('aria-label'));
    expect(labels()).toEqual(['Download the filter lists template', 'Export filter lists (Excel)', 'Export the filter lists of selected categories (Excel)', 'Import filter lists (Excel)']);

    page.host.querySelectorAll<HTMLButtonElement>('.store-filters__tab')[1].click();
    await page.settle(() => []);
    expect(labels()).toEqual([]);
  });

  it('gives a filter a search box only when it is ticked, and saves that', async () => {
    const page = open(StorefrontFiltersPageComponent, 'en');
    await page.settle(answer(true));
    const box = [...page.host.querySelectorAll<HTMLLabelElement>('.store-filters__visible')].find((l) => l.textContent!.includes('Search box'))!.querySelector('input')!;
    expect(box.checked).toBe(false);
    box.click();
    page.fixture.detectChanges();
    page.host.querySelector<HTMLButtonElement>('.store-filters__footer button:last-child')!.click();

    const saved = TestBed.inject(HttpTestingController).expectOne((r) => r.method === 'PUT').request.body as { items: { isSearchable: boolean }[] };
    expect(saved.items.map((i) => i.isSearchable)).toEqual([true]);
  });

  it('has no English sentence left in Arabic', async () => {
    const page = open(StorefrontFiltersPageComponent, 'ar');
    await page.settle(answer(true));
    expect(page.text()).toContain('نسخ سابقة');
    expect(page.text()).not.toMatch(english);
  });

  it('has none in the library or the preview either', async () => {
    const filter = {
      id: 'f', key: 'k', nameEn: 'نوع', nameAr: 'نوع', isMultiSelect: true, isActive: false, showWhenEmpty: false, defaultExpanded: true, scopeCategoryIds: ['x'],
      sortOrder: 0, productCount: 4, modifiedBy: 'x', modifiedOnUtc: '2026-12-20T10:00:00Z', values: [{ id: 'v', value: 'v', labelEn: 'أ', labelAr: 'أ', sortOrder: 0, isActive: true, productCount: 1 }],
    };
    const library = open(FilterLibraryComponent, 'ar');
    library.fixture.componentRef.setInput('canEdit', true);
    await library.settle(() => [filter]);
    library.host.querySelector<HTMLButtonElement>('.library__actions button')!.click();
    library.fixture.detectChanges();
    expect(library.text()).toContain('4');
    expect(library.text() + document.querySelector('.p-dialog')?.textContent).not.toMatch(english);
    TestBed.resetTestingModule();

    const preview = open(FilterPreviewComponent, 'ar');
    preview.fixture.componentRef.setInput('scopeOptions', []);
    await preview.settle((url) => (url.includes('filter-panel') ? { groups: [], appliedAttributes: {}, categories: [], resultCount: 0, minPrice: null, maxPrice: null } : { items: [], totalCount: 0 }));
    expect(preview.host.querySelector('.pv__controls')!.textContent! + [...preview.host.querySelectorAll('.pv__note')].map((n) => n.textContent)).not.toMatch(english);
  });

  it('previews the panel in the chosen language, whatever language the admin works in', async () => {
    const preview = open(FilterPreviewComponent, 'ar');
    preview.fixture.componentRef.setInput('scopeOptions', []);
    const empty = { groups: [], appliedAttributes: {}, categories: [], resultCount: 0, minPrice: null, maxPrice: null };
    const respond = (url: string) => (url.includes('i18n/en') ? en : url.includes('i18n/ar') ? ar : url.includes('filter-panel') ? empty : { items: [], totalCount: 0 });
    await preview.settle(respond);
    const title = () => preview.host.querySelector('.store-filters__title')!.textContent;
    expect(title()).toBe(en.PRODUCTS.FILTERS.TITLE);
    [...preview.host.querySelectorAll<HTMLButtonElement>('.pv__toggle button')].at(-1)!.click();
    await preview.settle(respond);
    expect(title()).toBe(ar.PRODUCTS.FILTERS.TITLE);
    expect(preview.host.querySelector('.pv__controls')!.textContent).toContain(ar.ADMIN.FILTER_SHEETS.PV_SCOPE);
  });
});
