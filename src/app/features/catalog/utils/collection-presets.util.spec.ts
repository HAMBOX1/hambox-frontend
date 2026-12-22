import { describe, expect, it } from 'vitest';

import { collectionColorVar } from './collection-presets.util';

describe('collectionColorVar', () => {
  it.each([
    ['info', 'var(--color-info)'],
    ['Blue', 'var(--color-info)'],
    ['price-green', 'var(--color-price-green)'],
    ['#1a2B3c', '#1a2B3c'],
    ['#abc', '#abc'],
    ['url(evil)', 'var(--admin-text-muted)'],
    [null, 'var(--admin-text-muted)'],
  ])('shows %s as %s', (stored, shown) => expect(collectionColorVar(stored)).toBe(shown));
});
