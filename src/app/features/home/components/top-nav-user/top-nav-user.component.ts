import { BrandWordmarkComponent } from '../../../../shared/components/brand-wordmark/brand-wordmark.component';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { CartNavWidgetComponent } from '../../../cart/components/cart-nav-widget/cart-nav-widget.component';
import { NavLink } from '../../models/storefront-home';
import { LanguageSwitcherComponent } from '../../../../shared/components/language-switcher/language-switcher.component';
import { CurrencySwitcherComponent } from '../../../../shared/components/currency-switcher/currency-switcher.component';
import { ThemeToggleComponent } from '../../../../shared/components/theme-toggle/theme-toggle.component';
import { StoreMenuComponent } from '../../../../shared/components/store-menu/store-menu.component';
import { StorefrontSearchComponent } from '../../../../shared/components/storefront-search/storefront-search.component';
import { StorefrontNavMode } from '../../../../shared/components/storefront-nav/storefront-nav.model';
import { isStorefrontNavLinkActive, navLinkQueryParams } from '../../../../shared/utils/storefront-nav.utils';
import { AccountMenuComponent } from '../../../../shared/components/account-menu/account-menu.component';
import { NotificationBellComponent } from '../../../../shared/components/notification-bell/notification-bell.component';

@Component({
  selector: 'app-top-nav-user',
  standalone: true,
  imports: [
    BrandWordmarkComponent,
    RouterLink,
    CartNavWidgetComponent,
    ThemeToggleComponent,
    LanguageSwitcherComponent,
    CurrencySwitcherComponent,
    StorefrontSearchComponent,
    StoreMenuComponent,
    NotificationBellComponent,
    AccountMenuComponent,
    TranslatePipe,
  ],
  templateUrl: './top-nav-user.component.html',
  styleUrl: './top-nav-user.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopNavUserComponent {
  private readonly router = inject(Router);

  links = input.required<readonly NavLink[]>();
  mode = input<StorefrontNavMode>('storefront');
  compact = input(false);
  elevated = input(false);

  protected readonly logoSrc = 'assets/images/top-nav/hambox-title.png';

  protected isLinkActive(link: NavLink): boolean {
    const tree = this.router.parseUrl(this.router.url);
    const segments = tree.root.children['primary']?.segments ?? [];
    const path = segments.length ? `/${segments.map((segment) => segment.path).join('/')}` : '/';
    return isStorefrontNavLinkActive(link, path, tree.queryParamMap);
  }

  protected linkQueryParams(link: NavLink): Record<string, string> | null {
    return navLinkQueryParams(link) ?? null;
  }
}
