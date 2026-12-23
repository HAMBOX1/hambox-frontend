import { Params, Router } from '@angular/router';

import { EMPTY_SELECTION, StorefrontSelection, writeSelection } from '../../../features/products/utils/storefront-selection.util';
import { StoreMenuNode } from './store-menu.model';

/** What the products page shows for this entry. Always starts afresh: a menu link replaces whatever was chosen before. */
export function menuSelection(node: Pick<StoreMenuNode, 'categoryId' | 'filters'>): StorefrontSelection {
  const attributes = Object.fromEntries(Object.entries(node.filters ?? {}).map(([key, values]) => [key.toLowerCase(), values.map((v) => v.toLowerCase())]));
  return { ...EMPTY_SELECTION, categoryIds: node.categoryId ? [node.categoryId.toLowerCase()] : [], attributes, pinned: Object.keys(attributes) };
}

const address = (router: Router, selection: StorefrontSelection): string =>
  router.serializeUrl(router.createUrlTree(['/products'], { queryParams: writeSelection(selection) as Params }));

/** Where an entry goes; null when it only holds others or opens a tab. */
export function menuHref(router: Router, node: StoreMenuNode): string | null {
  return node.url ?? (node.categoryId || node.filters ? address(router, menuSelection(node)) : null);
}

/**
 * Where "View all" goes. A group that has no page of its own shows the categories of everything in it together, when that is
 * exactly what they add up to.
 */
export function viewAllHref(router: Router, node: StoreMenuNode): string | null {
  const own = menuHref(router, node);
  if (own) {
    return own;
  }

  const categories = categoriesUnder(node);
  return categories?.length ? address(router, { ...EMPTY_SELECTION, categoryIds: [...new Set(categories)] }) : null;
}

/** Null when something inside is not simply a category. */
function categoriesUnder(node: StoreMenuNode): readonly string[] | null {
  const all: string[] = [];
  for (const child of node.children.filter((c) => c.kind !== 'banner')) {
    if (child.url || child.filters || child.opensTab) {
      return null;
    }

    const inside = child.categoryId ? [child.categoryId.toLowerCase()] : categoriesUnder(child);
    if (!inside) {
      return null;
    }

    all.push(...inside);
  }

  return all;
}

export const isExternal = (href: string): boolean => /^https:/i.test(href);

/** The letter a brand is listed under: A–Z as they are, everything else under "#", Arabic under its own letter. */
export function brandLetter(label: string): string {
  const first = label.trim().charAt(0).toLocaleUpperCase('en');
  return /\p{L}/u.test(first) ? first.normalize('NFD').charAt(0) : '#';
}
