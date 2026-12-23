import { ALL_SECTIONS } from '../../../shared/utils/storefront-nav.utils';
import { StoreCategoryNode, StoreSortOption } from '../models/product';

/** Everything the customer has chosen on the store. The address bar holds exactly this, so a page can be shared, reloaded and gone back to. */
export interface StorefrontSelection {
  readonly searchTerm: string;
  readonly section: string;
  readonly sort: StoreSortOption['value'];
  readonly categoryIds: readonly string[];
  /** Prices are in USD, whatever currency is shown. */
  readonly minPrice: number | null;
  readonly maxPrice: number | null;
  readonly inStockOnly: boolean;
  /** Filter key → chosen values, both lower case as the server reads them. */
  readonly attributes: Readonly<Record<string, readonly string[]>>;
  /** Filters that came with a menu link: they count, and can be changed, even where the category does not list them. */
  readonly pinned: readonly string[];
}

export const DEFAULT_SORT: StoreSortOption['value'] = 'featured';

export const EMPTY_SELECTION: StorefrontSelection = {
  searchTerm: '',
  section: ALL_SECTIONS,
  sort: DEFAULT_SORT,
  categoryIds: [],
  minPrice: null,
  maxPrice: null,
  inStockOnly: false,
  attributes: {},
  pinned: [],
};

/** The same place in the store with nothing picked in the panel. */
export function clearSelection(selection: StorefrontSelection): StorefrontSelection {
  return { ...EMPTY_SELECTION, searchTerm: selection.searchTerm, section: selection.section, sort: selection.sort };
}

export function countSelected(selection: StorefrontSelection): number {
  return (
    selection.categoryIds.length +
    Object.values(selection.attributes).reduce((total, values) => total + values.length, 0) +
    (selection.minPrice !== null ? 1 : 0) +
    (selection.maxPrice !== null ? 1 : 0) +
    (selection.inStockOnly ? 1 : 0)
  );
}

/** Ticks or unticks a value. A filter that takes one value replaces the one it had. */
export function toggleValue(selection: StorefrontSelection, key: string, value: string, multiSelect: boolean): StorefrontSelection {
  const current = selection.attributes[key] ?? [];
  const next = current.includes(value) ? current.filter((v) => v !== value) : multiSelect ? [...current, value] : [value];
  const { [key]: _, ...others } = selection.attributes;
  return { ...selection, attributes: next.length ? { ...others, [key]: next } : others };
}

/** The category and those above it, nearest first. */
export function categoryChain(id: string, byId: ReadonlyMap<string, StoreCategoryNode>): readonly StoreCategoryNode[] {
  const chain: StoreCategoryNode[] = [];
  for (let node = byId.get(id); node && !chain.includes(node); node = node.parentId ? byId.get(node.parentId) : undefined) {
    chain.push(node);
  }

  return chain;
}

/**
 * Ticks or unticks a category. The most exact choice counts: picking Games replaces Xbox, picking Xbox replaces what was picked
 * under it, and unticking the last one under Xbox leaves Xbox.
 */
export function toggleCategory(chosen: readonly string[], id: string, byId: ReadonlyMap<string, StoreCategoryNode>): readonly string[] {
  const isUnder = (child: string, parent: string) => child !== parent && categoryChain(child, byId).some((node) => node.id === parent);
  if (!chosen.includes(id)) {
    return [...chosen.filter((other) => !isUnder(other, id) && !isUnder(id, other)), id];
  }

  const rest = chosen.filter((other) => other !== id);
  const parent = categoryChain(id, byId)[1];
  return parent && !rest.some((other) => isUnder(other, parent.id)) ? [...rest, parent.id] : rest;
}

const list = (value: string | null): string[] => [...new Set((value ?? '').split(',').map((v) => v.trim().toLowerCase()).filter(Boolean))];

/** Reads the choices from the address; anything unreadable simply means "not chosen". */
export function readSelection(get: (name: string) => string | null): StorefrontSelection {
  return {
    searchTerm: get('q')?.trim() ?? '',
    section: get('section') || ALL_SECTIONS,
    sort: get('sort') || DEFAULT_SORT,
    categoryIds: list(get('category')).filter((id) => id !== 'all'),
    ...decodeFilters(get('f')),
  };
}

/** The query parameters for a selection. A null one is taken out of the address. */
export function writeSelection(selection: StorefrontSelection): Record<string, string | null> {
  return {
    q: selection.searchTerm || null,
    section: selection.section === ALL_SECTIONS ? null : selection.section,
    sort: selection.sort === DEFAULT_SORT ? null : selection.sort,
    category: selection.categoryIds.join(',') || null,
    f: encodeFilters(selection),
  };
}

export function sameSelection(left: StorefrontSelection, right: StorefrontSelection): boolean {
  const canonical = (selection: StorefrontSelection) =>
    JSON.stringify(
      writeSelection({
        ...selection,
        categoryIds: [...selection.categoryIds].sort(),
        pinned: [...selection.pinned].sort(),
        attributes: Object.fromEntries(
          Object.entries(selection.attributes)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, values]) => [key, [...values].sort()]),
        ),
      }),
    );
  return canonical(left) === canonical(right);
}

/** The pins that still have a value chosen; a cleared filter is no longer pinned. */
export function activePins(selection: StorefrontSelection): readonly string[] {
  return selection.pinned.filter((key) => (selection.attributes[key]?.length ?? 0) > 0);
}

function encodeFilters(selection: StorefrontSelection): string | null {
  const attributes = Object.entries(selection.attributes).filter(([, values]) => values.length > 0);
  const pinned = activePins(selection);
  const payload = {
    ...(attributes.length ? { a: Object.fromEntries(attributes) } : {}),
    ...(pinned.length ? { p: pinned } : {}),
    ...(selection.minPrice !== null ? { min: selection.minPrice } : {}),
    ...(selection.maxPrice !== null ? { max: selection.maxPrice } : {}),
    ...(selection.inStockOnly ? { s: 1 } : {}),
  };
  return Object.keys(payload).length ? JSON.stringify(payload) : null;
}

function decodeFilters(value: string | null): Pick<StorefrontSelection, 'minPrice' | 'maxPrice' | 'inStockOnly' | 'attributes' | 'pinned'> {
  try {
    const raw = (JSON.parse(value ?? '{}') ?? {}) as { a?: Record<string, unknown>; min?: unknown; max?: unknown; s?: unknown; p?: unknown };
    const attributes: Record<string, string[]> = {};
    for (const [key, values] of Object.entries(raw.a ?? {})) {
      const clean = Array.isArray(values) ? values.filter((v): v is string => typeof v === 'string' && v.length > 0) : [];
      if (clean.length) {
        attributes[key.toLowerCase()] = [...new Set(clean.map((v) => v.toLowerCase()))];
      }
    }

    const asked = Array.isArray(raw.p) ? raw.p.filter((key): key is string => typeof key === 'string').map((key) => key.toLowerCase()) : [];
    const pinned = [...new Set(asked)].filter((key) => attributes[key]);
    const price = (input: unknown) => (typeof input === 'number' && Number.isFinite(input) && input >= 0 ? input : null);
    return { minPrice: price(raw.min), maxPrice: price(raw.max), inStockOnly: raw.s === 1, attributes, pinned };
  } catch {
    return { minPrice: null, maxPrice: null, inStockOnly: false, attributes: {}, pinned: [] };
  }
}
