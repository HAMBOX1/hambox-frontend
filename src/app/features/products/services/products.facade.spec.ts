import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { CurrencyService } from '../../../core/currency/currency.service';
import { TranslationService } from '../../../core/i18n/translation.service';
import { StorefrontFilterPanel, StorefrontFilterQuery } from '../../catalog/models/product.model';
import { EMPTY_SELECTION, StorefrontSelection } from '../utils/storefront-selection.util';
import { ProductMarketingPageAvailabilityService } from './product-marketing-page-availability.service';
import { Products, StorefrontProductQuery } from './products';
import { ProductsFacade } from './products.facade';
import { StorefrontProductEnrichmentService } from './storefront-product-enrichment.service';

const node = (id: string, parentId: string | null, nameEn: string, nameAr: string) => ({ id, parentId, nameEn, nameAr });
const nodes = [node('xbox', null, 'Xbox', 'إكس بوكس'), node('games', 'xbox', 'Games', 'ألعاب'), node('pass', 'xbox', 'Game Pass', 'جيم باس'), node('empty', null, 'Empty', 'فاضي')];

const panel = (over: Partial<StorefrontFilterPanel> = {}): StorefrontFilterPanel => ({
  groups: [{ key: 'region', displayName: 'Region', displayNameAr: 'المنطقة', options: [{ value: 'US', label: 'United States', labelAr: 'أمريكا', count: 2 }] }],
  appliedAttributes: {}, categories: [{ id: 'xbox', count: 3 }, { id: 'games', count: 2 }], resultCount: 3, minPrice: 1, maxPrice: 9, ...over,
});

interface Pending<Q> { readonly query: Q; readonly answer: (value: unknown) => Promise<void>; readonly fail: () => Promise<void> }

function setUp() {
  const lists: Pending<StorefrontProductQuery>[] = [];
  const panels: Pending<StorefrontFilterQuery>[] = [];
  const ask = <Q>(into: Pending<Q>[]) => (query: Q) =>
    new Promise((resolve, reject) => {
      const settle = () => new Promise<void>((done) => setTimeout(done));
      into.push({ query, answer: (value) => (resolve(value), settle()), fail: () => (reject(new Error('down')), settle()) });
    });
  const language = signal<'en' | 'ar'>('en');
  TestBed.configureTestingModule({
    providers: [
      ProductsFacade,
      { provide: Products, useValue: { getActiveProducts: ask(lists), getFilterPanel: ask(panels), getCategoryNodes: async () => nodes } },
      { provide: StorefrontProductEnrichmentService, useValue: { configurations: signal({}), ensureLoaded: async () => undefined } },
      { provide: ProductMarketingPageAvailabilityService, useValue: { available: signal(new Set()), ensureLoaded: async () => undefined } },
      { provide: TranslationService, useValue: { language } },
      { provide: CurrencyService, useValue: { format: (usd: number) => `$${usd}` } },
    ],
  });
  return { facade: TestBed.inject(ProductsFacade), lists, panels, language };
}

const pick = (over: Partial<StorefrontSelection>): StorefrontSelection => ({ ...EMPTY_SELECTION, ...over });
const page = (...names: string[]) => ({ items: names.map((name) => ({ id: name, nameEn: name, nameAr: '', status: 'Active', categoryName: '', price: 1 })), totalCount: names.length });

describe('ProductsFacade', () => {
  it('asks the server for everything that is chosen, for the list and the panel alike', () => {
    const { facade, lists, panels } = setUp();
    void facade.apply(pick({ searchTerm: 'halo', section: 'games', categoryIds: ['games', 'pass'], minPrice: 5, inStockOnly: true, attributes: { region: ['us'] }, sort: 'price-asc' }));

    const chosen = { pinned: [], searchTerm: 'halo', section: 'games', categoryIds: ['games', 'pass'], minPrice: 5, maxPrice: undefined, inStockOnly: true, attributes: { region: ['us'] } };
    expect(panels[0].query).toEqual(chosen);
    expect(lists[0].query).toEqual({ ...chosen, pageNumber: 1, pageSize: 24, sortBy: 'PriceAsc' });
  });

  it('drops the choices that no longer apply, and only those', async () => {
    const { facade, panels } = setUp();
    void facade.apply(pick({ categoryIds: ['games'], attributes: { region: ['us'], duration: ['12-months'] } }));
    await panels[0].answer(panel({ appliedAttributes: { region: ['us'] } }));

    expect(facade.selection()).toEqual(pick({ categoryIds: ['games'], attributes: { region: ['us'] } }));
  });

  it('ignores a slow answer to an earlier choice', async () => {
    const { facade, lists, panels } = setUp();
    void facade.apply(pick({ categoryIds: ['games'] }));
    void facade.apply(pick({ categoryIds: ['pass'] }));
    await lists[1].answer(page('Ultimate'));
    await panels[1].answer(panel({ resultCount: 1 }));
    await lists[0].answer(page('Halo', 'Forza'));
    await panels[0].answer(panel({ resultCount: 2 }));

    expect(facade.items().map((item) => item.title)).toEqual(['Ultimate']);
    expect(facade.totalCount()).toBe(1);
    expect(facade.panelResultCount()).toBe(1);
    expect(facade.loading()).toBe(false);
  });

  it('keeps the filters and the choices when the panel cannot be loaded', async () => {
    const { facade, panels } = setUp();
    void facade.apply(pick({ attributes: { region: ['us'] } }));
    await panels[0].answer(panel({ appliedAttributes: { region: ['us'] } }));
    void facade.apply(pick({ attributes: { region: ['us'] }, inStockOnly: true }));
    await panels[1].fail();

    expect(facade.selection().attributes).toEqual({ region: ['us'] });
    expect(facade.filterGroups()).toHaveLength(1);
    expect(facade.panelLoading()).toBe(false);
  });

  it('does nothing for the selection it already shows, and only reorders when only the order changed', async () => {
    const { facade, lists, panels } = setUp();
    void facade.apply(EMPTY_SELECTION);
    await panels[0].answer(panel());
    void facade.apply(pick({}));
    expect(lists).toHaveLength(1);
    void facade.apply(pick({ sort: 'newest' }));
    expect(lists).toHaveLength(2);
    expect(panels).toHaveLength(1);
  });

  it('works on a copy while the phone panel is open: the page waits, the number follows', async () => {
    const { facade, lists, panels } = setUp();
    void facade.apply(EMPTY_SELECTION);
    await panels[0].answer(panel());

    facade.startDraft();
    void facade.changeDraft(pick({ categoryIds: ['games'], attributes: { duration: ['x'] } }));
    await panels[1].answer(panel({ resultCount: 2 }));
    expect(facade.panelResultCount()).toBe(2);
    expect(facade.panelSelection()).toEqual(pick({ categoryIds: ['games'] }));
    expect(facade.selection()).toEqual(EMPTY_SELECTION);
    expect(lists).toHaveLength(1);

    void facade.changeDraft(pick({ categoryIds: ['pass'] }));
    facade.discardDraft();
    await panels[2].answer(panel({ resultCount: 9 }));
    expect(facade.panelSelection()).toEqual(EMPTY_SELECTION);
    expect(facade.panelResultCount()).toBe(3);
  });

  it('offers only the categories with something on sale, plus the chosen one, and names them in the language of the store', async () => {
    const { facade, panels, language } = setUp();
    await facade.loadCategories();
    void facade.apply(pick({ categoryIds: ['pass'] }));
    expect(facade.categoryPills().map((p) => p.id)).toEqual(['pass']);
    await panels[0].answer(panel());

    expect(facade.categoryPills().map((p) => p.label)).toEqual(['Xbox', 'Games', 'Game Pass']);
    language.set('ar');
    expect(facade.categoryPills().map((p) => p.label)).toEqual(['إكس بوكس', 'ألعاب', 'جيم باس']);
    expect(facade.filterGroups()[0].label).toBe('المنطقة');
  });

  it('names every choice on its chip and knows what is left without it', async () => {
    const { facade, panels } = setUp();
    await facade.loadCategories();
    const selection = pick({ categoryIds: ['games'], minPrice: 5, inStockOnly: true, attributes: { region: ['us'] } });
    void facade.apply(selection);
    expect(facade.chips().map((c) => c.id)).not.toContain('region:us'); // never by its inner name while the panel is on its way
    await panels[0].answer(panel({ appliedAttributes: { region: ['us'] } }));

    expect(facade.chips().map((c) => c.label ?? `${c.labelKey} ${c.value ?? ''}`.trim())).toEqual([
      'Xbox: Games', 'PRODUCTS.FILTERS.CHIP_MIN $5', 'PRODUCTS.FILTERS.IN_STOCK_ONLY', 'Region: United States',
    ]);
    expect(facade.chips().at(-1)!.without).toEqual({ ...selection, attributes: {} });
    expect(facade.chips()[0].without.categoryIds).toEqual(['xbox']);
    expect(facade.selectedCount()).toBe(4);
  });
});
