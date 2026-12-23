import { StoreCategoryNode } from '../models/product';
import {
  clearSelection, countSelected, EMPTY_SELECTION, readSelection, sameSelection, StorefrontSelection, toggleCategory, toggleValue, writeSelection,
} from './storefront-selection.util';

const node = (id: string, parentId: string | null = null): StoreCategoryNode => ({ id, parentId, nameEn: id, nameAr: null });
const tree = new Map([node('xbox'), node('games', 'xbox'), node('pass', 'xbox'), node('ps')].map((n) => [n.id, n]));
const read = (params: Record<string, string | null>) => readSelection((name) => params[name] ?? null);

describe('storefront selection', () => {
  it('survives the address bar unchanged', () => {
    const selection: StorefrontSelection = {
      searchTerm: 'halo', section: 'games', sort: 'price-asc', categoryIds: ['games', 'pass'], minPrice: 5, maxPrice: 40.5, inStockOnly: true,
      attributes: { region: ['us', 'uk'], 'game-mode': ['multiplayer'] },
      pinned: ['region'],
    };

    expect(read(writeSelection(selection))).toEqual(selection);
    expect(Object.values(writeSelection(EMPTY_SELECTION))).toEqual([null, null, null, null, null]);
  });

  it('reads links made before several categories could be chosen', () => {
    expect(read({ category: 'AB-1', f: '{"a":{"Region":["US"]},"s":1}' })).toEqual({
      ...EMPTY_SELECTION, categoryIds: ['ab-1'], inStockOnly: true, attributes: { region: ['us'] },
    });
    expect(read({ category: 'all' }).categoryIds).toEqual([]);
  });

  it('takes a broken or hand-edited value as nothing chosen', () => {
    expect(read({ f: '{not json' })).toEqual(EMPTY_SELECTION);
    expect(read({ f: 'null' })).toEqual(EMPTY_SELECTION);
    expect(read({ f: JSON.stringify({ a: { region: 'us' }, min: -3, max: 'x' }) })).toEqual(EMPTY_SELECTION);
  });

  it('does not mind the order things were picked in', () => {
    const one = { ...EMPTY_SELECTION, categoryIds: ['a', 'b'], attributes: { x: ['1', '2'], y: ['3'] } };
    const other = { ...EMPTY_SELECTION, categoryIds: ['b', 'a'], attributes: { y: ['3'], x: ['2', '1'] } };
    expect(sameSelection(one, other)).toBe(true);
    expect(sameSelection(one, { ...other, sort: 'newest' })).toBe(false);
  });

  it('keeps the most exact category, and goes back to its platform when the last one is unticked', () => {
    expect(toggleCategory([], 'xbox', tree)).toEqual(['xbox']);
    expect(toggleCategory(['xbox'], 'games', tree)).toEqual(['games']);
    expect(toggleCategory(['games'], 'pass', tree)).toEqual(['games', 'pass']);
    expect(toggleCategory(['games', 'pass', 'ps'], 'xbox', tree)).toEqual(['ps', 'xbox']);
    expect(toggleCategory(['games', 'pass'], 'pass', tree)).toEqual(['games']);
    expect(toggleCategory(['games'], 'games', tree)).toEqual(['xbox']);
    expect(toggleCategory(['xbox'], 'xbox', tree)).toEqual([]);
  });

  it('adds values to a filter, or replaces the one it has when it takes only one; both can be unticked', () => {
    const us = toggleValue(EMPTY_SELECTION, 'region', 'us', true);
    expect(toggleValue(us, 'region', 'uk', true).attributes).toEqual({ region: ['us', 'uk'] });
    expect(toggleValue(us, 'region', 'uk', false).attributes).toEqual({ region: ['uk'] });
    expect(toggleValue(us, 'region', 'us', false).attributes).toEqual({});
  });

  it('counts every choice, and clearing keeps only the search, the tab and the order', () => {
    const selection = { ...read({ q: 'halo', section: 'games', sort: 'newest', category: 'games' }), minPrice: 0, inStockOnly: true, attributes: { a: ['1', '2'] } };
    expect(countSelected(selection)).toBe(5);
    expect(clearSelection(selection)).toEqual({ ...EMPTY_SELECTION, searchTerm: 'halo', section: 'games', sort: 'newest' });
  });

  it('keeps the filters of a menu link pinned in the address until they are cleared', () => {
    const pinned = { ...EMPTY_SELECTION, attributes: { brand: ['amazon'], region: ['us'] }, pinned: ['brand'] };
    const params = writeSelection(pinned);
    expect(readSelection((name) => params[name] ?? null)).toEqual(pinned);
    const cleared = writeSelection(toggleValue(pinned, 'brand', 'amazon', true));
    expect(readSelection((name) => cleared[name] ?? null)).toMatchObject({ attributes: { region: ['us'] }, pinned: [] });
    expect(readSelection((name) => (name === 'f' ? '{"p":["brand",5]}' : null)).pinned).toEqual([]);
  });
});
