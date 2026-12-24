import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { provideApiTestBed } from '../../../../../testing/common-test.providers';
import { routes } from '../../admin-suppliers.routes';
import { SupplierPriceSearchPageComponent } from './supplier-price-search-page.component';

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const URL_ = '/api/v1/suppliers/price-search';

const offer = (over: object = {}) => ({
  supplierId: 's1', supplierName: 'Bamboo', externalProductId: 'e1', name: 'Steam 10 USD', brandName: null, priceBasis: 'Cost',
  price: 9.3, maxPrice: null, currency: 'USD', priceInBase: 9.3, available: true, imageUrl: null, ...over,
});
const found = (name: string) => ({ name, status: 'Found', best: offer(), others: [], notAnswered: [] });

describe('SupplierPriceSearchPageComponent', () => {
  let fixture: ComponentFixture<SupplierPriceSearchPageComponent>;
  let http: HttpTestingController;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let c: any;
  const text = () => (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');

  beforeEach(async () => {
    // The tab strip measures itself, and jsdom cannot.
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    await TestBed.configureTestingModule({
      imports: [SupplierPriceSearchPageComponent],
      providers: [provideApiTestBed(), provideHttpClientTesting(), provideRouter([]), provideTranslateService({ lang: 'en', fallbackLang: 'en' })],
    }).compileComponents();
    fixture = TestBed.createComponent(SupplierPriceSearchPageComponent);
    http = TestBed.inject(HttpTestingController);
    c = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
  });

  it('has its own address, not taken for a supplier id', () => {
    const paths = routes.map((r) => r.path);
    expect(paths.indexOf('price-search')).toBeGreaterThan(-1);
    expect(paths.indexOf('price-search')).toBeLessThan(paths.indexOf(':id'));
  });

  it('asks the suppliers only when told to, never while typing', () => {
    c.term.set('steam 10');
    fixture.detectChanges();
    http.expectNone((r) => r.url === URL_);
    void c.search();
    expect(http.expectOne((r) => r.url === URL_).request.params.get('term')).toBe('steam 10');
  });

  it('shows the offers in the order given, the lowest one marked, and names who did not answer', async () => {
    c.term.set('steam 10');
    void c.search();
    http.expectOne((r) => r.url === URL_).flush({
      baseCurrency: 'USD',
      items: [offer(), offer({ externalProductId: 'e2', supplierName: 'GlobeTopper', priceBasis: 'FaceValue', price: 1, maxPrice: 500, priceInBase: null })],
      suppliers: [
        { supplierId: 's1', supplierName: 'Bamboo', status: 'Ok', count: 1, mayHaveMore: false, message: null },
        { supplierId: 's3', supplierName: 'Visoria', status: 'Failed', count: 0, mayHaveMore: false, message: 'It did not answer.' },
      ],
    });
    await tick();
    fixture.detectChanges();

    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.price-offer')].map((r) => r.textContent!);
    expect(rows.length).toBe(2);
    expect(rows[0]).toContain('ADMIN.SUPPLIERS.PRICE_SEARCH.LOWEST');
    expect(rows[1]).not.toContain('ADMIN.SUPPLIERS.PRICE_SEARCH.LOWEST');
    expect(rows[1]).toContain('ADMIN.SUPPLIERS.PRICE_SEARCH.BASIS_FACEVALUE');
    expect(text()).toContain('Visoria');
    expect(text()).toContain('It did not answer.');
  });

  it('marks an offer of a supplier that is off, in the search and in the sheet', async () => {
    c.result.set({ baseCurrency: 'USD', items: [offer({ supplierEnabled: false }), offer({ externalProductId: 'e2' })], suppliers: [] });
    fixture.detectChanges();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.price-offer')].map((r) => r.textContent!);
    expect(rows[0]).toContain('ADMIN.SUPPLIERS.PRICE_SEARCH.OFF');
    expect(rows[1]).not.toContain('ADMIN.SUPPLIERS.PRICE_SEARCH.OFF');
    expect(text()).toContain('ADMIN.SUPPLIERS.PRICE_SEARCH.OFF_NOTE');
  });

  it('never says no supplier has the product when no supplier answered', async () => {
    const silent = { supplierId: 's3', supplierName: 'Visoria', status: 'Failed', count: 0, mayHaveMore: false, message: 'x' };
    c.result.set({ baseCurrency: 'USD', items: [], suppliers: [silent] });
    fixture.detectChanges();
    expect(text()).toContain('ADMIN.SUPPLIERS.PRICE_SEARCH.NOBODY');
    expect(text()).not.toContain('ADMIN.SUPPLIERS.PRICE_SEARCH.NOTHING');
    c.result.set({ baseCurrency: 'USD', items: [], suppliers: [silent, { ...silent, supplierId: 's1', status: 'Ok' }] });
    fixture.detectChanges();
    expect(c.emptyKey()).toBe('ADMIN.SUPPLIERS.PRICE_SEARCH.NOTHING_SO_FAR');
    c.result.set({ baseCurrency: 'USD', items: [], suppliers: [{ ...silent, status: 'Ok' }] });
    fixture.detectChanges();
    expect(c.emptyKey()).toBe('ADMIN.SUPPLIERS.PRICE_SEARCH.NOTHING');
    expect(text()).toContain('ADMIN.SUPPLIERS.PRICE_SEARCH.NOTHING');
  });

  it('a card value or an unavailable offer is never called the lowest price', async () => {
    expect(c.isLowest(offer({ priceBasis: 'FaceValue' }), 0)).toBe(false);
    expect(c.isLowest(offer({ priceBasis: 'Listed' }), 0)).toBe(false);
    expect(c.isLowest(offer({ available: false }), 0)).toBe(false);
    expect(c.isLowest(offer(), 0)).toBe(true);
    expect(c.isLowest(offer(), 1)).toBe(false);
  });

  it('an older answer never replaces a newer search', async () => {
    c.term.set('one');
    void c.search();
    c.term.set('two');
    void c.search();
    const [one, two] = http.match((r) => r.url === URL_);
    two.flush({ baseCurrency: 'USD', items: [offer({ name: 'TWO' })], suppliers: [] });
    if (!one.cancelled) one.flush({ baseCurrency: 'USD', items: [offer({ name: 'ONE' })], suppliers: [] });
    await tick();
    expect(c.result().items[0].name).toBe('TWO');
  });

  async function upload(names: string[]): Promise<void> {
    void c.readSheet(new File(['x'], 'p.xlsx'));
    http.expectOne((r) => r.url === `${URL_}/sheet/read`).flush({ rows: names.map((name, i) => ({ row: i + 2, name })), repeated: 1, empty: 0 });
    await tick();
  }

  it('goes through a sheet five names at a time and then offers the file', async () => {
    await upload(['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7']);
    const first = http.expectOne((r) => r.url === `${URL_}/sheet/match`);
    expect(first.request.body.names).toEqual(['a1', 'a2', 'a3', 'a4', 'a5']);
    first.flush(first.request.body.names.map(found));
    await tick();
    expect(c.percent()).toBe(71);
    const second = http.expectOne((r) => r.url === `${URL_}/sheet/match`);
    expect(second.request.body.names).toEqual(['a6', 'a7']);
    second.flush([found('a6'), { name: 'a7', status: 'Review', best: null, others: [offer()], notAnswered: ['Visoria'] }]);
    await tick();
    fixture.detectChanges();

    expect(c.running()).toBe(false);
    expect(c.counts()).toEqual({ found: 6, review: 1, missing: 0 });
    void c.download();
    const file = http.expectOne((r) => r.url === `${URL_}/sheet/export`);
    expect(file.request.body.rows.length).toBe(7);
  });

  it('keeps what it has when the connection drops, and carries on from there', async () => {
    await upload(['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
    http.expectOne((r) => r.url === `${URL_}/sheet/match`).flush(['a1', 'a2', 'a3', 'a4', 'a5'].map(found));
    await tick();
    http.expectOne((r) => r.url === `${URL_}/sheet/match`).flush(null, { status: 502, statusText: 'Bad gateway' });
    await tick();
    expect(c.running()).toBe(false);
    expect(c.rows().length).toBe(5);
    expect(c.sheetError()).toBe('ADMIN.SUPPLIERS.PRICE_SEARCH.FAILED');

    void c.run();
    const again = http.expectOne((r) => r.url === `${URL_}/sheet/match`);
    expect(again.request.body.names).toEqual(['a6']);
    again.flush([found('a6')]);
    await tick();
    expect(c.rows().length).toBe(6);
  });

  it('stops asking when told to stop or when the page is left', async () => {
    await upload(['a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
    c.stop();
    http.expectOne((r) => r.url === `${URL_}/sheet/match`).flush(['a1', 'a2', 'a3', 'a4', 'a5'].map(found));
    await tick();
    http.expectNone((r) => r.url === `${URL_}/sheet/match`);
    void c.run();
    fixture.destroy();
    http.match((r) => r.url === `${URL_}/sheet/match`).forEach((r) => !r.cancelled && r.flush([found('a6')]));
    await tick();
  });

  it('says why a sheet was refused', async () => {
    void c.readSheet(new File(['x'], 'p.xlsx'));
    http.expectOne((r) => r.url === `${URL_}/sheet/read`).flush({ detail: 'No product names' }, { status: 400, statusText: 'Bad' });
    await tick();
    expect(c.sheetError()).toContain('No product names');
    expect(c.running()).toBe(false);
  });
});
