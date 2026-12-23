import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';

import ar from '../../../../../../public/assets/i18n/ar.json';
import en from '../../../../../../public/assets/i18n/en.json';
import { errorInterceptor } from '../../../../core/interceptors/error.interceptor';
import { PermissionService } from '../../../../core/permissions/permission.service';
import { API_BASE_URL } from '../../../../core/tokens/api-base-url.token';
import { EMPTY_CONTENT, MenuEditor, MenuItem, menuRows, moveItem, placeUnder, possibleParents, removeItem } from './store-menu-draft';
import { StoreMenuPageComponent } from './store-menu-page.component';

const item = (id: string, parentId: string | null = null, more: Partial<MenuItem['content']> = {}, tab = 'categories'): MenuItem => ({ id, tab, parentId, content: { ...EMPTY_CONTENT, labelEn: id, labelAr: `${id}ع`, ...more } });
const names = (items: readonly MenuItem[]) => menuRows(items, 'categories').map((r) => '-'.repeat(r.depth) + r.item.id);

describe('arranging the menu', () => {
  const items = [item('a'), item('a1', 'a'), item('b'), item('a2', 'a'), item('b1', 'b'), item('b11', 'b1'), item('p', null, {}, 'platforms')];

  it('moves an item among its siblings, taking what is in it along', () => {
    expect(names(items)).toEqual(['a', '-a1', '-a2', 'b', '-b1', '--b11']);
    expect(names(moveItem(items, 'b', -1))).toEqual(['b', '-b1', '--b11', 'a', '-a1', '-a2']);
    expect(names(moveItem(items, 'a1', 1))).toEqual(['a', '-a2', '-a1', 'b', '-b1', '--b11']);
    expect(moveItem(items, 'a', -1)).toBe(items);
  });

  it('offers only places that keep the menu three deep and out of circles', () => {
    const under = (id: string) => possibleParents(items, items.find((i) => i.id === id)!).map((r) => r.item.id);
    expect(under('b')).toEqual([]);
    expect(under('b1')).toEqual(['a', 'b']);
    expect(under('a1')).toEqual(['a', 'a2', 'b', 'b1']);
    expect(names(placeUnder(items, 'b1', 'a'))).toEqual(['a', '-a1', '-a2', '-b1', '--b11', 'b']);
  });

  it('removes an item with everything in it', () => expect(names(removeItem(items, 'b'))).toEqual(['a', '-a1', '-a2']));
});

const editor = (items: MenuItem[], version = 'v1', problem = 'None'): MenuEditor => ({
  version, items,
  states: items.map((i) => ({ id: i.id, isShown: problem === 'None', problem: problem as never, productCount: 4 })),
  preview: { tabs: [], service: [] },
});

async function page(lang: 'en' | 'ar' = 'en', start = editor([item('Cards')])) {
  TestBed.configureTestingModule({
    imports: [StoreMenuPageComponent],
    providers: [
      provideRouter([]), provideHttpClient(withInterceptors([errorInterceptor])), provideHttpClientTesting(), provideTranslateService(), { provide: API_BASE_URL, useValue: '' },
      { provide: PermissionService, useValue: { isOwner: () => true, hasPermission: () => true, hasAnyPermission: () => true } },
    ],
  });
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('en', en);
  translate.setTranslation('ar', ar);
  translate.use(lang);
  const fixture = TestBed.createComponent(StoreMenuPageComponent);
  const http = TestBed.inject(HttpTestingController);
  const settle = async () => { await fixture.whenStable(); fixture.detectChanges(); };
  fixture.detectChanges();
  http.expectOne((r) => r.url.endsWith('/store-menu')).flush(start);
  http.match((r) => !r.url.endsWith('/store-menu')).forEach((r) => r.flush([]));
  await settle();
  const host = fixture.nativeElement as HTMLElement;
  const button = (text: string) => [...host.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent!).trim() === text)!;
  return { host, http, settle, button, click: async (text: string) => { button(text).click(); await settle(); }, text: () => host.textContent!.replace(/\s+/g, ' ') };
}

describe('StoreMenuPageComponent', () => {
  it('saves the whole menu against the version that was opened', async () => {
    const p = await page();
    expect(p.button('Save the menu').disabled).toBe(true);
    await p.click('Add an item inside: Cards');
    await p.click('Save the menu');
    const request = p.http.expectOne((r) => r.method === 'PUT');
    expect(request.request.body.version).toBe('v1');
    expect(request.request.body.items.map((i: MenuItem) => [i.content.labelEn, i.parentId])).toEqual([['Cards', null], ['New item', 'Cards']]);
    request.flush(editor(request.request.body.items, 'v2'));
    await p.settle();
    expect(p.button('Save the menu').disabled).toBe(true);
  });

  it('keeps the changes and says so when someone else saved first', async () => {
    const p = await page();
    await p.click('Add item');
    await p.click('Save the menu');
    p.http.expectOne((r) => r.method === 'PUT').flush({ title: 'Bad Request', detail: 'x' }, { status: 409, statusText: 'Conflict' });
    await p.settle();
    expect(p.text()).toContain('Someone else saved the menu while you were editing.');
    expect(p.text()).toContain('New item');
    expect(p.button('Save the menu').disabled).toBe(false);
  });

  it('loads the approved menu without saving it, still answering to the opened version', async () => {
    const p = await page('en', editor([]));
    await p.click('Load the approved menu');
    p.http.expectOne((r) => r.url.endsWith('/approved')).flush(editor([item('Gift')], 'other', 'NoTarget'));
    await p.settle();
    expect(p.text()).toContain('Goes nowhere');
    p.http.expectNone((r) => r.method === 'PUT');
    await p.click('Save the menu');
    expect(p.http.expectOne((r) => r.method === 'PUT').request.body.version).toBe('v1');
  });

  it('is all in Arabic', async () => {
    const p = await page('ar', editor([item('بطاقات', null, { labelAr: 'بطاقات' })], 'v1', 'CategoryInactive'));
    p.host.querySelector<HTMLElement>('.store-menu-page__name')!.click();
    await p.settle();
    expect(p.text()).toContain('القسم غير مفعّل');
    expect(p.text()).not.toMatch(/ADMIN\.|STORE_MENU/);
  });
});
