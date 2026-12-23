import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';

import ar from '../../../../../public/assets/i18n/ar.json';
import en from '../../../../../public/assets/i18n/en.json';
import { API_BASE_URL } from '../../../core/tokens/api-base-url.token';
import { readSelection } from '../../../features/products/utils/storefront-selection.util';
import { StoreMenuPanelComponent } from './store-menu-panel.component';
import { StoreMenuComponent } from './store-menu.component';
import { StoreMenu, StoreMenuNode } from './store-menu.model';
import { brandLetter } from './store-menu.util';

const node = (id: string, more: Partial<StoreMenuNode> = {}): StoreMenuNode => ({
  id, kind: 'link', labelEn: id, labelAr: `${id} ع`, textEn: null, textAr: null, imageUrl: null, backgroundColor: null, textColor: null,
  categoryId: null, filters: null, url: null, opensTab: null, children: [], ...more,
});
const brand = (id: string, children: StoreMenuNode[] = []) => node(id, { filters: { brand: [id.toLowerCase()] }, children });

const MENU: StoreMenu = {
  tabs: [
    { key: 'categories', items: [
      node('Platforms', { opensTab: 'platforms' }),
      node('Sale', { kind: 'banner', textEn: 'Half price', url: 'https://partner.example/x' }),
      node('Cards', { children: [node('Xbox cards', { categoryId: 'C1' }), node('PS cards', { categoryId: 'C2' })] }),
      node('Mixed', { children: [node('One', { categoryId: 'C1' }), node('Page', { url: '/faq' })] }),
    ] },
    { key: 'platforms', items: [node('PlayStation', { categoryId: 'PS', children: [node('Essential', { categoryId: 'PLUS', filters: { Tier: ['Essential'] } })] })] },
    { key: 'brands', items: [node('Brands', { kind: 'brands', children: [brand('Xbox'), brand('Amazon', [node('Gift Cards', { categoryId: 'GC', filters: { brand: ['amazon'] } })]), brand('Adidas')] })] },
  ],
  service: [node('Support', { url: '/account/support' })],
};

function open(language: 'en' | 'ar' = 'en') {
  TestBed.configureTestingModule({ imports: [StoreMenuPanelComponent], providers: [provideRouter([]), provideTranslateService()] });
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('en', en);
  translate.setTranslation('ar', ar);
  translate.use(language);
  const go = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const fixture = TestBed.createComponent(StoreMenuPanelComponent);
  fixture.componentRef.setInput('menu', MENU);
  fixture.componentRef.setInput('language', language);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const find = (text: string) => [...host.querySelectorAll<HTMLElement>('a, button')].find((e) => e.textContent!.trim() === text)!;
  return {
    host, go, find, fixture,
    click: (text: string) => { find(text).click(); fixture.detectChanges(); },
    labels: () => [...host.querySelectorAll('.menu__list:not(.menu__list--service) .menu__label')].map((e) => e.textContent!.trim()),
  };
}

const chosen = (link: HTMLElement) => {
  const params = new URL(link.getAttribute('href')!, 'https://shop.example').searchParams;
  return readSelection((name) => params.get(name));
};

describe('StoreMenuPanelComponent', () => {
  it('keeps the three tabs apart, with the service links under each', () => {
    const page = open();
    expect(page.labels()).toEqual(['Platforms', 'Cards', 'Mixed']);
    page.click('Brands');
    expect(page.labels()).toEqual(['Adidas', 'Amazon', 'Xbox']);
    page.click('Categories');
    page.click('Platforms'); // the tab
    expect(page.labels()).toEqual(['PlayStation']);
    expect(page.find('Support').getAttribute('href')).toBe('/account/support');
  });

  it('opens another tab from an item that points at it', () => {
    const page = open();
    page.host.querySelector<HTMLElement>('.menu__item .menu__row')!.click();
    page.fixture.detectChanges();
    expect(page.labels()).toEqual(['PlayStation']);
  });

  it('expands a branch, and its View all shows everything in it', () => {
    const page = open();
    expect(page.find('Cards').getAttribute('aria-expanded')).toBe('false');
    page.click('Cards');
    expect(page.find('Cards').getAttribute('aria-expanded')).toBe('true');
    expect(page.labels()).toEqual(['Platforms', 'Cards', 'View all', 'Xbox cards', 'PS cards', 'Mixed']);
    expect(chosen(page.find('View all')).categoryIds).toEqual(['c1', 'c2']);
    page.click('Cards');
    expect(page.labels()).not.toContain('View all');
    page.click('Mixed'); // a page cannot be part of a product list, so there is no honest "all"
    expect(page.labels()).not.toContain('View all');
  });

  it('starts afresh on the products page, with the filters of the link chosen and pinned', () => {
    const page = open();
    page.host.querySelectorAll<HTMLElement>('.menu__tab')[1].click();
    page.fixture.detectChanges();
    page.click('PlayStation');
    expect(chosen(page.find('Essential'))).toMatchObject({ categoryIds: ['plus'], attributes: { tier: ['essential'] }, pinned: ['tier'], searchTerm: '', minPrice: null });
    page.click('Essential');
    expect(page.go).toHaveBeenCalledWith(page.find('Essential').getAttribute('href'));
  });

  it('finds a brand by either name and lists the rest by letter', () => {
    const page = open();
    page.click('Brands');
    const letters = () => [...page.host.querySelectorAll('.menu__letter')].map((e) => e.textContent);
    expect(letters()).toEqual(['A', 'X']);
    const search = page.host.querySelector('input')!;
    const type = (text: string) => { search.value = text; search.dispatchEvent(new Event('input')); page.fixture.detectChanges(); };
    type('AMAZON ع');
    expect(page.labels()).toEqual(['Amazon']);
    type('nothing');
    expect(page.host.textContent).toContain('No brand matches your search.');
    expect(['Élan', '7UP', ' noon', 'شاهد'].map(brandLetter)).toEqual(['E', '#', 'N', 'ش']);
  });

  it('opens another site in a new tab, leaving the store where it is', () => {
    const page = open();
    const banner = page.host.querySelector<HTMLAnchorElement>('a.menu__banner')!;
    expect([banner.target, banner.rel, banner.textContent!.includes('Half price')]).toEqual(['_blank', 'noopener noreferrer', true]);
    banner.addEventListener('click', (e) => e.preventDefault());
    banner.click();
    expect(page.go).not.toHaveBeenCalled();
  });

  it('goes nowhere from the preview', () => {
    const page = open();
    page.fixture.componentRef.setInput('preview', true);
    page.fixture.detectChanges();
    page.click('Support');
    expect(page.go).not.toHaveBeenCalled();
  });

  it('speaks Arabic', () => {
    const page = open('ar');
    page.click('Cards ع');
    expect(page.labels()).toContain('عرض الكل');
    expect(page.host.textContent).not.toMatch(/STORE_MENU|View all/);
  });
});

describe('StoreMenuComponent', () => {
  function header(menu: StoreMenu | null) {
    TestBed.configureTestingModule({ imports: [StoreMenuComponent], providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideTranslateService(), { provide: API_BASE_URL, useValue: '' }] });
    const fixture = TestBed.createComponent(StoreMenuComponent);
    fixture.detectChanges();
    const request = TestBed.inject(HttpTestingController).expectOne((r) => r.url.endsWith('/storefront/menu'));
    if (menu) {
      request.flush(menu);
    } else {
      request.flush({}, { status: 503, statusText: 'Coming soon' });
    }

    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  it('leaves the header as it was while there is no menu, or none can be had', async () => {
    for (const menu of [{ tabs: [], service: [] }, null]) {
      TestBed.resetTestingModule();
      const { fixture, host } = header(menu);
      await fixture.whenStable();
      fixture.detectChanges();
      expect(host.querySelector('button')).toBeNull();
    }
  });

  it('opens above the page, holds the page still, and lets go when it closes', async () => {
    const { fixture, host } = header(MENU);
    await fixture.whenStable();
    fixture.detectChanges();
    const dialog = host.querySelector('dialog')!;
    dialog.showModal = vi.fn();
    dialog.close = vi.fn(() => void dialog.dispatchEvent(new Event('close')));
    host.querySelector('button')!.click();
    fixture.detectChanges();
    expect(dialog.showModal).toHaveBeenCalledOnce();
    expect(document.body.style.overflow).toBe('hidden');
    host.querySelector<HTMLElement>('.store-menu__close')!.click();
    fixture.detectChanges();
    expect(document.body.style.overflow).toBe('');
    expect(host.querySelector('app-store-menu-panel')).toBeNull();
  });
});
