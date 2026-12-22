import { describe, expect, it } from 'vitest';

import { saleState, saleWindowText } from './sale-window.util';

const now = new Date('2027-01-15T12:00:00Z');

describe('sale window', () => {
  it('writes whole days as days, keeps times of day, and reads left to right inside Arabic text', () => {
    expect(saleWindowText('2027-01-01T00:00:00Z', '2027-01-31T23:59:59Z')).toBe('\u20662027-01-01 → 2027-01-31\u2069');
    expect(saleWindowText('2027-02-01T13:30:00Z', null)).toBe('\u20662027-02-01 13:30 → …\u2069');
    expect(saleWindowText(null, null)).toBe('');
  });

  it('knows when the sale price applies', () => {
    expect(saleState(null, null, now)).toBe('active');
    expect(saleState('2027-01-01T00:00:00Z', '2027-01-31T23:59:59Z', now)).toBe('active');
    expect(saleState('2027-02-01T00:00:00Z', null, now)).toBe('scheduled');
    expect(saleState(null, '2027-01-14T23:59:59Z', now)).toBe('ended');
  });
});
