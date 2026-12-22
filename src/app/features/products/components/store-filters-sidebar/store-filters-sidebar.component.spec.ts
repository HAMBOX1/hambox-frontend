import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';

import ar from '../../../../../../public/assets/i18n/ar.json';
import en from '../../../../../../public/assets/i18n/en.json';
import { CurrencyService } from '../../../../core/currency/currency.service';
import { EMPTY_SELECTION, StorefrontSelection } from '../../utils/storefront-selection.util';
import { StoreFiltersSidebarComponent } from './store-filters-sidebar.component';

const options = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `v${i + 1}`, label: `Value ${i + 1}`, count: i === 1 ? 0 : 5 }));
const group = (over: object = {}) => ({ id: 'region', label: 'Region', multiSelect: true, searchable: false, options: options(3), ...over });
const nodes = [
  { id: 'xbox', parentId: null, nameEn: 'Xbox', nameAr: 'إكس بوكس' }, { id: 'games', parentId: 'xbox', nameEn: 'Games', nameAr: null },
  { id: 'dlc', parentId: 'xbox', nameEn: 'DLC', nameAr: null }, { id: 'empty', parentId: null, nameEn: 'Empty', nameAr: null },
];

/** 2 pounds to the dollar, to see that prices are kept in USD. */
const currency = { currency: signal('EGP'), convertFromBase: (usd: number) => usd * 2, convertToBase: (shown: number) => shown / 2 };

function open(inputs: Record<string, unknown> = {}, lang: 'en' | 'ar' = 'en') {
  TestBed.configureTestingModule({ imports: [StoreFiltersSidebarComponent], providers: [provideTranslateService(), { provide: CurrencyService, useValue: currency }] });
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('en', en);
  translate.setTranslation('ar', ar);
  translate.use(lang);
  const fixture = TestBed.createComponent(StoreFiltersSidebarComponent);
  const set = (values: Record<string, unknown>) => {
    Object.entries(values).forEach(([key, value]) => fixture.componentRef.setInput(key, value));
    fixture.detectChanges();
  };
  const changes: StorefrontSelection[] = [];
  fixture.componentInstance.selectionChange.subscribe((s) => changes.push(s));
  set({ filterGroups: [group()], language: lang, ...inputs });
  const host = fixture.nativeElement as HTMLElement;
  const all = <T extends HTMLElement>(css: string) => [...host.querySelectorAll<T>(css)];
  const panel = (id: string) => host.querySelector<HTMLElement>(`#filter-panel-${id}`)!;
  return {
    set, changes, host, all, panel, fixture,
    header: (id: string) => host.querySelector<HTMLButtonElement>(`[aria-controls="filter-panel-${id}"]`)!,
    labels: (id: string) => [...panel(id).querySelectorAll('.store-filters__option-text')].map((e) => e.textContent),
    boxes: (id: string) => [...panel(id).querySelectorAll<HTMLInputElement>('input[type=checkbox]')],
    click: (el: HTMLElement | null | undefined) => { el!.click(); fixture.detectChanges(); },
  };
}

const pick = (over: Partial<StorefrontSelection>): StorefrontSelection => ({ ...EMPTY_SELECTION, ...over });

describe('StoreFiltersSidebarComponent', () => {
  it('starts with every filter closed, says how many values are chosen, and opens on a click', () => {
    const page = open({ categoryNodes: nodes, categoryCounts: [{ id: 'xbox', count: 1 }], selection: pick({ attributes: { region: ['v1', 'v3'] } }) });
    expect(['category', 'region', 'price', 'availability'].map((id) => page.panel(id).hidden)).toEqual([true, true, true, true]);
    expect(page.header('region').querySelector('.store-filters__count')!.textContent).toBe('2');

    page.click(page.header('region'));
    expect(page.panel('region').hidden).toBe(false);
    expect(page.header('region').getAttribute('aria-expanded')).toBe('true');
  });

  it('greys out a value with no products, unless it is chosen: then it can still be taken out', () => {
    const page = open();
    expect(page.boxes('region').map((b) => b.disabled)).toEqual([false, true, false]);
    page.set({ selection: pick({ attributes: { region: ['v2'] } }) });
    expect(page.boxes('region')[1].disabled).toBe(false);
    page.click(page.boxes('region')[1]);
    expect(page.changes).toEqual([EMPTY_SELECTION]);
  });

  it('replaces the value of a filter that takes only one, and lets it be unticked', () => {
    const page = open({ filterGroups: [group({ multiSelect: false })], selection: pick({ attributes: { region: ['v1'] } }) });
    page.click(page.boxes('region')[2]);
    page.click(page.boxes('region')[0]);
    expect(page.changes.map((c) => c.attributes)).toEqual([{ region: ['v3'] }, {}]);
  });

  it('cuts a long filter short with "show more", keeping what is chosen in sight', () => {
    const page = open({ filterGroups: [group({ options: options(12) })], selection: pick({ attributes: { region: ['v11'] } }) });
    expect(page.labels('region')).toHaveLength(9);
    expect(page.labels('region').at(-1)).toBe('Value 11');
    page.click(page.panel('region').querySelector<HTMLElement>('.store-filters__more'));
    expect(page.labels('region')).toHaveLength(12);
    page.click(page.panel('region').querySelector<HTMLElement>('.store-filters__more'));
    expect(page.labels('region')).toHaveLength(9);
  });

  it('has a search box only where the admin asked for one', () => {
    const page = open({ filterGroups: [group({ options: options(12) })] });
    expect(page.all('[type=search]')).toHaveLength(0);
    page.set({ filterGroups: [group({ options: options(12), searchable: true })] });
    const box = page.host.querySelector<HTMLInputElement>('[type=search]')!;
    box.value = '12';
    box.dispatchEvent(new Event('input'));
    page.fixture.detectChanges();
    expect(page.labels('region')).toEqual(['Value 12']);
  });

  it('lists the categories with something on sale as a tree, the platform half ticked when something under it is chosen', () => {
    const page = open({ categoryNodes: nodes, categoryCounts: [{ id: 'xbox', count: 3 }, { id: 'games', count: 2 }, { id: 'dlc', count: 0 }], selection: pick({ categoryIds: ['games'] }) });
    expect(page.labels('category')).toEqual(['Xbox']);
    expect(page.boxes('category')[0].indeterminate).toBe(true);
    expect(page.boxes('category')[0].checked).toBe(false);

    page.click(page.panel('category').querySelector<HTMLElement>('.store-filters__branch'));
    expect(page.labels('category')).toEqual(['Xbox', 'Games', 'DLC']);
    expect(page.boxes('category').map((b) => [b.checked, b.disabled])).toEqual([[false, false], [true, false], [false, true]]);
    page.click(page.boxes('category')[0]);
    expect(page.changes[0].categoryIds).toEqual(['xbox']);
  });

  it('waits for a pause in typing, keeps prices in USD and does not search a crossed range', () => {
    vi.useFakeTimers();
    try {
      const page = open({ priceBounds: { min: 1, max: 50 } });
      const [min, max] = page.panel('price').querySelectorAll<HTMLInputElement>('input[type=number]');
      const type = (el: HTMLInputElement, value: string) => { el.value = value; el.dispatchEvent(new Event('input')); page.fixture.detectChanges(); };
      type(min, '1');
      type(min, '10');
      expect(page.changes).toEqual([]);
      vi.advanceTimersByTime(600);
      expect(page.changes).toEqual([pick({ minPrice: 5 })]);

      page.set({ selection: page.changes[0] });
      type(max, '4');
      vi.advanceTimersByTime(600);
      expect(page.changes).toHaveLength(1);
      expect(page.host.textContent).toContain('The minimum is above the maximum.');

      page.set({ selection: pick({ maxPrice: 20 }) });
      expect([min.value, max.value]).toEqual(['', '40']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('is a dialog on a phone: Escape closes it, and the button carries the number of results', () => {
    const page = open({ mobileOpen: true, resultCount: 7 });
    const closed = vi.fn();
    const shown = vi.fn();
    page.fixture.componentInstance.closeMobile.subscribe(closed);
    page.fixture.componentInstance.showResults.subscribe(shown);
    expect(page.host.querySelector('aside')!.getAttribute('role')).toBe('dialog');
    page.host.querySelector('aside')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toHaveBeenCalledOnce();
    const button = page.host.querySelector<HTMLElement>('.store-filters__footer-btn--primary')!;
    expect(button.textContent).toContain('Show results (7)');
    page.click(button);
    expect(shown).toHaveBeenCalledOnce();
  });

  it('clears everything but the search, the tab and the order', () => {
    const page = open({ selection: pick({ searchTerm: 'halo', section: 'games', sort: 'newest', categoryIds: ['games'], minPrice: 3, attributes: { region: ['v1'] } }) });
    page.click(page.host.querySelector<HTMLElement>('.store-filters__reset'));
    expect(page.changes).toEqual([pick({ searchTerm: 'halo', section: 'games', sort: 'newest' })]);
  });

  it('has no English left in Arabic', () => {
    const page = open({ filterGroups: [], categoryNodes: [nodes[0]], categoryCounts: [{ id: 'xbox', count: 1 }], priceBounds: { min: 1, max: 9 }, selection: pick({ minPrice: 2 }), mobileOpen: true, resultCount: 3 }, 'ar');
    expect(page.host.textContent!.replace('EGP', '').replace('EGP', '')).not.toMatch(/[A-Za-z]{2,}/);
    expect(page.all('[aria-label]').map((e) => e.getAttribute('aria-label')).join()).not.toMatch(/[A-Za-z]{2,}/);
  });
});
