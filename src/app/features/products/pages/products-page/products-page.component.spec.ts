import { Location } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AnalyticsService } from '../../../../core/analytics/analytics.service';
import { CurrencyService } from '../../../../core/currency/currency.service';
import { TranslationService } from '../../../../core/i18n/translation.service';
import { StorefrontFilterQuery } from '../../../catalog/models/product.model';
import { Home } from '../../../home/services/home';
import { StorefrontNavLinksService } from '../../../home/services/storefront-nav-links.service';
import { ProductMarketingPageAvailabilityService } from '../../services/product-marketing-page-availability.service';
import { Products } from '../../services/products';
import { StorefrontProductEnrichmentService } from '../../services/storefront-product-enrichment.service';
import { StorefrontViewModeService } from '../../services/storefront-view-mode.service';
import { StorefrontSelection } from '../../utils/storefront-selection.util';
import { ProductsPageComponent } from './products-page.component';

const node = (id: string) => ({ id, parentId: null, nameEn: id, nameAr: null });

/** The page's own logic, without its many parts: what the address and the selection do to each other. */
async function open(url: string) {
  const asked: StorefrontFilterQuery[] = [];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'products', component: ProductsPageComponent }]),
      { provide: AnalyticsService, useValue: { search: () => undefined } },
      { provide: Home, useValue: { loadHomeData: () => Promise.reject(new Error()) } },
      { provide: StorefrontNavLinksService, useValue: { links: signal([]) } },
      { provide: StorefrontViewModeService, useValue: { mode: signal('list'), ensureLoaded: () => undefined } },
      { provide: StorefrontProductEnrichmentService, useValue: { configurations: signal({}), ensureLoaded: async () => undefined } },
      { provide: ProductMarketingPageAvailabilityService, useValue: { available: signal(new Set()), ensureLoaded: async () => undefined } },
      { provide: TranslationService, useValue: { language: signal('en') } },
      { provide: CurrencyService, useValue: { format: String } },
      {
        provide: Products,
        useValue: {
          getCategoryNodes: async () => ['games', 'pass'].map(node),
          getActiveProducts: async (query: StorefrontFilterQuery) => (asked.push(query), { items: [], totalCount: 0 }),
          // Duration exists for passes only.
          getFilterPanel: async (query: StorefrontFilterQuery) => ({
            groups: [], categories: [], resultCount: 0, minPrice: null, maxPrice: null,
            appliedAttributes: Object.fromEntries(Object.entries(query.attributes ?? {}).filter(([key]) => key !== 'duration' || query.categoryIds?.includes('pass'))),
          }),
        },
      },
    ],
  });
  TestBed.overrideComponent(ProductsPageComponent, { set: { template: '', imports: [] } });
  const harness = await RouterTestingHarness.create();
  TestBed.inject(Router).setUpLocationChangeListener(); // "back" is the browser's doing
  const settle = () => new Promise((done) => setTimeout(done, 20));
  const page = (await harness.navigateByUrl(url, ProductsPageComponent)) as unknown as {
    selection: () => StorefrontSelection; panelSelection: () => StorefrontSelection; change(s: StorefrontSelection): Promise<void>; onCategoryChange(id: string): void;
    onPanelChange(s: StorefrontSelection): void; onOpenMobileFilters(): void; onCloseMobileFilters(): void; onShowResults(): void; filtersMobileOpen: () => boolean;
  };
  await settle();
  const address = () => Object.fromEntries(new URLSearchParams(TestBed.inject(Router).url.split('?')[1] ?? ''));
  return { page, asked, address, settle, back: async () => (TestBed.inject(Location).back(), settle()) };
}

const f = (attributes: object) => encodeURIComponent(JSON.stringify({ a: attributes }));

describe('ProductsPageComponent', () => {
  it('opens a shared link as it was, and drops from the address what does not exist there', async () => {
    const { page, address } = await open(`/products?category=games,gone&f=${f({ region: ['us'], duration: ['1'] })}`);
    expect(page.selection().categoryIds).toEqual(['games']);
    expect(address()).toEqual({ category: 'games', f: '{"a":{"region":["us"]}}' });
  });

  it('goes back to the choices before, one at a time', async () => {
    const { page, address, asked, back } = await open('/products?category=games');
    await page.change({ ...page.selection(), attributes: { region: ['us'] } });
    await page.change({ ...page.selection(), attributes: { region: ['us', 'uk'] } });
    expect(address()['f']).toBe('{"a":{"region":["us","uk"]}}');
    await back();
    expect(page.selection().attributes).toEqual({ region: ['us'] });
    await back();
    expect(page.selection()).toMatchObject({ categoryIds: ['games'], attributes: {} });
    expect(asked.at(-1)!.attributes).toEqual({});
    expect(asked).toHaveLength(5);
  });

  it('keeps both of two quick choices', async () => {
    const { page, address, settle } = await open('/products');
    void page.change({ ...page.selection(), categoryIds: ['games'] });
    void page.change({ ...page.selection(), categoryIds: [...page.selection().categoryIds, 'pass'] });
    await settle();
    expect(address()).toEqual({ category: 'games,pass' });
    expect(page.selection().categoryIds).toEqual(['games', 'pass']);
  });

  it('removing the category a filter belongs to clears it everywhere', async () => {
    const { page, address, settle } = await open(`/products?category=games,pass&f=${f({ duration: ['1'] })}`);
    expect(page.selection().attributes).toEqual({ duration: ['1'] });
    await page.change({ ...page.selection(), categoryIds: ['games'] });
    await settle();
    expect(page.selection().attributes).toEqual({});
    expect(address()).toEqual({ category: 'games' });
  });

  it('on a phone, changes nothing until "show results"; closing forgets', async () => {
    const { page, address, asked, settle } = await open('/products');
    page.onOpenMobileFilters();
    page.onPanelChange({ ...page.panelSelection(), categoryIds: ['games'] });
    await settle();
    expect(address()).toEqual({});
    page.onCloseMobileFilters();
    expect(page.panelSelection().categoryIds).toEqual([]);

    page.onOpenMobileFilters();
    page.onPanelChange({ ...page.panelSelection(), categoryIds: ['pass'] });
    await settle();
    expect(asked).toHaveLength(1);
    page.onShowResults();
    await settle();
    expect(address()).toEqual({ category: 'pass' });
    expect(page.filtersMobileOpen()).toBe(false);
    expect(asked).toHaveLength(2);
  });

  it('starts afresh in the category picked from the bar, in the same order', async () => {
    const { page, address, settle } = await open(`/products?sort=newest&category=pass&f=${f({ duration: ['1'] })}`);
    page.onCategoryChange('games');
    await settle();
    expect(address()).toEqual({ sort: 'newest', category: 'games' });
  });
});
