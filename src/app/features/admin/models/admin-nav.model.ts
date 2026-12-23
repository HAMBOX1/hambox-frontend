import { PERMISSIONS } from '../../../core/permissions/permission.constants';

export type AdminNavId =
  | 'dashboard'
  | 'stars'
  | 'missions'
  | 'business'
  | 'membership-codes'
  | 'rewards'
  | 'cosmetics'
  | 'loyalty'
  | 'products'
  | 'categories'
  | 'image-library'
  | 'change-history'
  | 'deleted-codes'
  | 'storefront-filters'
  | 'store-menu'
  | 'collections'
  | 'roles'
  | 'security'
  | 'promotions'
  | 'floating-ads'
  | 'memberships'
  | 'referrals'
  | 'customers'
  | 'reviews'
  | 'themes'
  | 'campaigns'
  | 'page-builder'
  | 'faqs'
  | 'legal'
  | 'suppliers'
  | 'payment-gateways'
  | 'communication'
  | 'orders'
  | 'operations'
  | 'support'
  | 'analytics'
  | 'reports'
  | 'settings'
  | 'whatsapp';

export interface AdminNavItem {
  readonly id: AdminNavId;
  readonly labelKey: string;
  readonly route: string;
  readonly icon: string;
  readonly permission?: string | readonly string[];
  /** Shown only to the primary admin (Owner), regardless of permissions. */
  readonly ownerOnly?: boolean;
}

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    id: 'dashboard',
    labelKey: 'ADMIN.NAV.DASHBOARD',
    route: '/admin/dashboard',
    icon: 'pi pi-th-large',
    permission: PERMISSIONS.Dashboard.View,
  },
  {
    id: 'products',
    labelKey: 'ADMIN.NAV.PRODUCTS',
    route: '/admin/products',
    icon: 'pi pi-shopping-bag',
    permission: PERMISSIONS.Catalog.Products.View,
  },
  {
    id: 'categories',
    labelKey: 'ADMIN.NAV.CATEGORIES',
    route: '/admin/categories',
    icon: 'pi pi-tags',
    permission: PERMISSIONS.Catalog.Categories.View,
  },
  {
    id: 'storefront-filters',
    labelKey: 'ADMIN.NAV.STOREFRONT_FILTERS',
    route: '/admin/storefront-filters',
    icon: 'pi pi-filter',
    permission: PERMISSIONS.Catalog.Categories.View,
  },
  {
    id: 'store-menu',
    labelKey: 'ADMIN.NAV.STORE_MENU',
    route: '/admin/store-menu',
    icon: 'pi pi-sitemap',
    permission: PERMISSIONS.Catalog.Categories.View,
  },
  {
    id: 'deleted-codes',
    labelKey: 'ADMIN.NAV.DELETED_CODES',
    route: '/admin/deleted-codes',
    icon: 'pi pi-lock',
    ownerOnly: true,
  },
  {
    id: 'image-library',
    labelKey: 'ADMIN.NAV.IMAGE_LIBRARY',
    route: '/admin/image-library',
    icon: 'pi pi-images',
    permission: PERMISSIONS.Catalog.Products.View,
  },
  {
    id: 'change-history',
    labelKey: 'ADMIN.NAV.CHANGE_HISTORY',
    route: '/admin/catalog-history',
    icon: 'pi pi-history',
    permission: PERMISSIONS.Catalog.History.View,
  },
  {
    id: 'collections',
    labelKey: 'ADMIN.NAV.COLLECTIONS',
    route: '/admin/collections',
    icon: 'pi pi-folder',
    permission: PERMISSIONS.Catalog.Collections.View,
  },
  {
    id: 'roles',
    labelKey: 'ADMIN.NAV.ROLES',
    route: '/admin/roles',
    icon: 'pi pi-shield',
    permission: PERMISSIONS.Roles.View,
  },
  {
    id: 'security',
    labelKey: 'ADMIN.NAV.SECURITY',
    route: '/admin/security',
    icon: 'pi pi-lock',
    permission: PERMISSIONS.Security.View,
  },
  {
    id: 'promotions',
    labelKey: 'ADMIN.NAV.PROMOTIONS',
    route: '/admin/promotions',
    icon: 'pi pi-percentage',
    permission: PERMISSIONS.Promotions.View,
  },
  {
    id: 'floating-ads',
    labelKey: 'ADMIN.NAV.FLOATING_ADS',
    route: '/admin/floating-ads',
    icon: 'pi pi-megaphone',
    permission: PERMISSIONS.Promotions.View,
  },
  {
    id: 'memberships',
    labelKey: 'ADMIN.NAV.MEMBERSHIPS',
    route: '/admin/memberships',
    icon: 'pi pi-id-card',
    permission: PERMISSIONS.Memberships.View,
  },
  {
    id: 'membership-codes',
    labelKey: 'ADMIN.NAV.MEMBERSHIP_CODES',
    route: '/admin/memberships/codes',
    icon: 'pi pi-ticket',
    permission: PERMISSIONS.Memberships.Assign,
  },
  {
    id: 'customers',
    labelKey: 'ADMIN.NAV.CUSTOMERS',
    route: '/admin/customers',
    icon: 'pi pi-users',
    permission: PERMISSIONS.Security.ManageUsers,
  },
  {
    id: 'business',
    labelKey: 'ADMIN.NAV.BUSINESS',
    route: '/admin/business',
    icon: 'pi pi-briefcase',
    permission: PERMISSIONS.B2B.View,
  },
  {
    id: 'loyalty',
    labelKey: 'ADMIN.NAV.LOYALTY',
    route: '/admin/loyalty',
    icon: 'pi pi-crown',
    permission: PERMISSIONS.Loyalty.View,
  },
  {
    id: 'missions',
    labelKey: 'ADMIN.NAV.MISSIONS',
    route: '/admin/stars/missions',
    icon: 'pi pi-flag',
    permission: PERMISSIONS.Stars.View,
  },
  {
    id: 'rewards',
    labelKey: 'ADMIN.NAV.REWARDS',
    route: '/admin/stars/rewards',
    icon: 'pi pi-gift',
    permission: PERMISSIONS.Stars.View,
  },
  {
    id: 'cosmetics',
    labelKey: 'ADMIN.NAV.COSMETICS',
    route: '/admin/stars/cosmetics',
    icon: 'pi pi-id-card',
    permission: PERMISSIONS.Stars.View,
  },
  {
    id: 'stars',
    labelKey: 'ADMIN.NAV.STARS',
    route: '/admin/stars',
    icon: 'pi pi-star-fill',
    permission: PERMISSIONS.Stars.View,
  },
  {
    id: 'referrals',
    labelKey: 'ADMIN.NAV.REFERRALS',
    route: '/admin/referrals',
    icon: 'pi pi-share-alt',
    permission: PERMISSIONS.Referral.View,
  },
  {
    id: 'reviews',
    labelKey: 'ADMIN.NAV.REVIEWS',
    route: '/admin/reviews',
    icon: 'pi pi-star',
    permission: PERMISSIONS.Reviews.View,
  },
  {
    id: 'themes',
    labelKey: 'ADMIN.NAV.THEMES',
    route: '/admin/themes',
    icon: 'pi pi-palette',
    permission: PERMISSIONS.Themes.View,
  },
  {
    id: 'campaigns',
    labelKey: 'ADMIN.NAV.CAMPAIGNS',
    route: '/admin/campaigns',
    icon: 'pi pi-megaphone',
    permission: PERMISSIONS.Campaigns.View,
  },
  {
    id: 'page-builder',
    labelKey: 'ADMIN.NAV.PAGE_BUILDER',
    route: '/admin/page-builder',
    icon: 'pi pi-objects-column',
    permission: PERMISSIONS.PageBuilder.View,
  },
  {
    id: 'faqs',
    labelKey: 'ADMIN.NAV.FAQS',
    route: '/admin/faqs',
    icon: 'pi pi-question-circle',
    permission: PERMISSIONS.Faq.View,
  },
  {
    id: 'legal',
    labelKey: 'ADMIN.NAV.LEGAL',
    route: '/admin/legal',
    icon: 'pi pi-file-check',
    permission: PERMISSIONS.Legal.View,
  },
  {
    id: 'suppliers',
    labelKey: 'ADMIN.NAV.SUPPLIERS',
    route: '/admin/suppliers',
    icon: 'pi pi-truck',
    permission: PERMISSIONS.Suppliers.View,
  },
  {
    id: 'payment-gateways',
    labelKey: 'ADMIN.NAV.PAYMENT_GATEWAYS',
    route: '/admin/payment-gateways',
    icon: 'pi pi-credit-card',
    permission: PERMISSIONS.PaymentGateways.View,
  },
  {
    id: 'communication',
    labelKey: 'ADMIN.NAV.COMMUNICATION',
    route: '/admin/communication',
    icon: 'pi pi-send',
    permission: PERMISSIONS.Communication.View,
  },
  {
    id: 'orders',
    labelKey: 'ADMIN.NAV.ORDERS',
    route: '/admin/orders',
    icon: 'pi pi-shopping-bag',
    permission: PERMISSIONS.Orders.View,
  },
  {
    id: 'operations',
    labelKey: 'ADMIN.NAV.OPERATIONS',
    route: '/admin/operations',
    icon: 'pi pi-sitemap',
    permission: PERMISSIONS.Operations.View,
  },
  {
    id: 'support',
    labelKey: 'ADMIN.NAV.SUPPORT',
    route: '/admin/support',
    icon: 'pi pi-ticket',
    permission: PERMISSIONS.Support.View,
  },
  {
    id: 'analytics',
    labelKey: 'ADMIN.NAV.ANALYTICS',
    route: '/admin/analytics',
    icon: 'pi pi-chart-line',
    permission: PERMISSIONS.Analytics.View,
  },
  {
    id: 'reports',
    labelKey: 'ADMIN.NAV.REPORTS',
    route: '/admin/reports',
    icon: 'pi pi-file',
    permission: PERMISSIONS.Reports.View,
  },
  {
    id: 'settings',
    labelKey: 'ADMIN.NAV.SETTINGS',
    route: '/admin/settings',
    icon: 'pi pi-cog',
    permission: PERMISSIONS.Settings.View,
  },
  {
    id: 'whatsapp',
    labelKey: 'ADMIN.NAV.WHATSAPP',
    route: '/admin/whatsapp',
    icon: 'pi pi-whatsapp',
    permission: PERMISSIONS.WhatsAppBot.View,
  },
] as const;

export interface AdminNavGroup {
  readonly id: string;
  readonly labelKey: string;
  readonly icon: string;
  /** Items shown inside the group, in order. Items that belong to no group stay top-level. */
  readonly itemIds: readonly AdminNavId[];
}

/**
 * The sidebar folds its long list into a few collapsible groups so only the section being worked in is open.
 * The order of `dashboard`, the groups and `settings` below is the order they appear in; any item missing from
 * every group (a future addition) is appended as a plain link.
 */
export const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  {
    id: 'catalog',
    labelKey: 'ADMIN.NAV.GROUP_CATALOG',
    icon: 'pi pi-shopping-bag',
    itemIds: ['products', 'categories', 'collections', 'storefront-filters', 'store-menu', 'image-library', 'change-history', 'suppliers', 'deleted-codes'],
  },
  {
    id: 'marketing',
    labelKey: 'ADMIN.NAV.GROUP_MARKETING',
    icon: 'pi pi-megaphone',
    itemIds: ['promotions', 'floating-ads', 'campaigns', 'referrals'],
  },
  {
    id: 'membership',
    labelKey: 'ADMIN.NAV.GROUP_MEMBERSHIP',
    icon: 'pi pi-star',
    itemIds: ['memberships', 'membership-codes', 'business', 'loyalty', 'stars', 'missions', 'rewards', 'cosmetics'],
  },
  {
    id: 'storefront',
    labelKey: 'ADMIN.NAV.GROUP_STOREFRONT',
    icon: 'pi pi-palette',
    itemIds: ['page-builder', 'themes', 'faqs', 'legal'],
  },
  {
    id: 'sales',
    labelKey: 'ADMIN.NAV.GROUP_SALES',
    icon: 'pi pi-receipt',
    itemIds: ['customers', 'orders', 'support', 'reviews', 'payment-gateways', 'communication', 'whatsapp', 'operations'],
  },
  {
    id: 'security',
    labelKey: 'ADMIN.NAV.GROUP_SECURITY',
    icon: 'pi pi-shield',
    itemIds: ['security', 'roles'],
  },
  {
    id: 'insights',
    labelKey: 'ADMIN.NAV.GROUP_INSIGHTS',
    icon: 'pi pi-chart-line',
    itemIds: ['analytics', 'reports'],
  },
];

/**
 * The one nav item for the page at `url`: the item whose route is the longest match, so on
 * `/admin/stars/missions` only Missions is marked, not Stars (`/admin/stars`) as well.
 */
export function findActiveNavItemId(url: string, items: readonly AdminNavItem[]): string | null {
  const path = url.split(/[?#]/)[0];
  let best: AdminNavItem | null = null;
  for (const item of items) {
    if ((path === item.route || path.startsWith(item.route + '/')) && (!best || item.route.length > best.route.length)) {
      best = item;
    }
  }
  return best?.id ?? null;
}
