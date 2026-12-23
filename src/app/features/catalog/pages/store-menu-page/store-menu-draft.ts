import { StoreMenu } from '../../../../shared/components/store-menu/store-menu.model';

export type MenuItemKind = 'Link' | 'Banner' | 'Brands';

export interface MenuItemContent {
  readonly kind: MenuItemKind;
  readonly labelEn: string | null;
  readonly labelAr: string | null;
  readonly textEn: string | null;
  readonly textAr: string | null;
  readonly imageUrl: string | null;
  readonly backgroundColor: string | null;
  readonly textColor: string | null;
  readonly categoryId: string | null;
  readonly filters: Readonly<Record<string, readonly string[]>> | null;
  readonly url: string | null;
  readonly opensTab: string | null;
  readonly filterKey: string | null;
  readonly isVisible: boolean;
  readonly startsOnUtc: string | null;
  readonly endsOnUtc: string | null;
}

export interface MenuItem {
  readonly id: string;
  readonly tab: string;
  readonly parentId: string | null;
  readonly content: MenuItemContent;
}

export type MenuProblem = 'None' | 'NoTarget' | 'CategoryMissing' | 'CategoryInactive' | 'Empty' | 'FilterMissing' | 'TabEmpty';

export interface MenuItemState {
  readonly id: string;
  readonly isShown: boolean;
  readonly problem: MenuProblem;
  readonly productCount: number | null;
}

export interface MenuEditor {
  readonly version: string;
  readonly items: readonly MenuItem[];
  readonly states: readonly MenuItemState[];
  readonly preview: StoreMenu;
}

export interface MenuRow {
  readonly item: MenuItem;
  readonly depth: number;
  readonly isFirst: boolean;
  readonly isLast: boolean;
}

export const MENU_TABS = ['categories', 'platforms', 'brands', 'service'] as const;
const MAX_DEPTH = 3;

export const EMPTY_CONTENT: MenuItemContent = {
  kind: 'Link', labelEn: null, labelAr: null, textEn: null, textAr: null, imageUrl: null, backgroundColor: null, textColor: null,
  categoryId: null, filters: null, url: null, opensTab: null, filterKey: null, isVisible: true, startsOnUtc: null, endsOnUtc: null,
};

const siblings = (items: readonly MenuItem[], item: MenuItem) => items.filter((i) => i.tab === item.tab && i.parentId === item.parentId);

/** The items of a tab as they are shown: each under its parent. */
export function menuRows(items: readonly MenuItem[], tab: string, parentId: string | null = null, depth = 0): readonly MenuRow[] {
  const here = items.filter((i) => i.tab === tab && i.parentId === parentId);
  return here.flatMap((item, i) => [{ item, depth, isFirst: i === 0, isLast: i === here.length - 1 }, ...menuRows(items, tab, item.id, depth + 1)]);
}

/** The item and everything under it. */
export function withInside(items: readonly MenuItem[], id: string): ReadonlySet<string> {
  const all = new Set([id]);
  for (let size = 0; size !== all.size; ) {
    size = all.size;
    items.filter((i) => i.parentId && all.has(i.parentId)).forEach((i) => all.add(i.id));
  }

  return all;
}

export function removeItem(items: readonly MenuItem[], id: string): readonly MenuItem[] {
  const gone = withInside(items, id);
  return items.filter((i) => !gone.has(i.id));
}

/** Swaps the item with the one before (-1) or after (+1) it under the same parent. */
export function moveItem(items: readonly MenuItem[], id: string, by: -1 | 1): readonly MenuItem[] {
  const item = items.find((i) => i.id === id)!;
  const near = siblings(items, item);
  const other = near[near.indexOf(item) + by];
  return other ? items.map((i) => (i === item ? other : i === other ? item : i)) : items;
}

/** Puts the item, with what is in it, last under another one. */
export function placeUnder(items: readonly MenuItem[], id: string, parentId: string | null): readonly MenuItem[] {
  const item = items.find((i) => i.id === id)!;
  return item.parentId === parentId ? items : [...items.filter((i) => i !== item), { ...item, parentId }];
}

/** The items this one could be put under without making the menu too deep or going round in a circle. */
export function possibleParents(items: readonly MenuItem[], item: MenuItem): readonly MenuRow[] {
  const rows = menuRows(items, item.tab);
  const inside = withInside(items, item.id);
  const own = rows.filter((row) => inside.has(row.item.id)).map((row) => row.depth);
  const height = own.length ? Math.max(...own) - Math.min(...own) + 1 : 1;
  return rows.filter((row) => !inside.has(row.item.id) && canHold(row, height));
}

export const canHold = (row: MenuRow, height = 1): boolean => row.item.content.kind === 'Link' && row.depth + 1 + height <= MAX_DEPTH;
