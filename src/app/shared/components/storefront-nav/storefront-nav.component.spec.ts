import { TestBed } from '@angular/core/testing';

import { Auth } from '../../../features/auth/services/auth';
import { StorefrontNavComponent } from './storefront-nav.component';

describe('StorefrontNavComponent', () => {
  let page: { y: number; height: number };

  function create() {
    TestBed.configureTestingModule({
      imports: [StorefrontNavComponent],
      providers: [{ provide: Auth, useValue: { isAuthenticated: () => false } }],
    });
    TestBed.overrideComponent(StorefrontNavComponent, { set: { imports: [], template: '{{ compact() }}' } });
    const fixture = TestBed.createComponent(StorefrontNavComponent);
    fixture.componentRef.setInput('links', []);
    fixture.detectChanges();
    return {
      text: () => {
        fixture.detectChanges();
        return fixture.nativeElement.textContent.trim();
      },
      scroll: (y: number, height = page.height) => {
        page = { y, height };
        window.dispatchEvent(new Event('scroll'));
      },
    };
  }

  beforeEach(() => {
    page = { y: 0, height: 1830 };
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => page.y);
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockImplementation(() => page.height);
  });

  afterEach(() => vi.restoreAllMocks());

  it('shrinks on the way down and grows on the way up', () => {
    const nav = create();
    nav.scroll(400);
    expect(nav.text()).toBe('true');
    nav.scroll(300);
    expect(nav.text()).toBe('false');
  });

  it('does not take its own change of height for a scroll', () => {
    const nav = create();
    nav.scroll(672);
    expect(nav.text()).toBe('true');
    // The header lost 40px, so the browser moved the page to keep its content still.
    nav.scroll(632, 1790);
    expect(nav.text()).toBe('true');
    // From there the customer's own scrolling counts again.
    nav.scroll(560, 1790);
    expect(nav.text()).toBe('false');
    nav.scroll(600, 1830);
    expect(nav.text()).toBe('false');
  });

  it('is always full size near the top', () => {
    const nav = create();
    nav.scroll(400);
    nav.scroll(20, 1790);
    expect(nav.text()).toBe('false');
  });
});
