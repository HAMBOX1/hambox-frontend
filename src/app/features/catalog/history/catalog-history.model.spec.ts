import ar from '../../../../../public/assets/i18n/ar.json';
import en from '../../../../../public/assets/i18n/en.json';
import { explainReason, humanize, nameOf } from './catalog-history.model';

function translator(file: unknown) {
  return (key: string, params: Record<string, string> = {}): string => {
    const text = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], file);
    return typeof text === 'string' ? text.replace(/{{(\w+)}}/g, (_, name) => params[name]) : key;
  };
}

describe('change history wording', () => {
  const arabic = translator(ar);
  const english = translator(en);

  it('makes a name without a translation readable', () => {
    expect(humanize('SetPendingMerge')).toBe('Set pending merge');
    expect(nameOf('NAMES', 'UpdateProduct', english)).toBe('Update product');
    expect(nameOf('NAMES', 'UpdateProduct', arabic)).toBe('تعديل منتج');
    expect(nameOf('FIELDS', 'ParentSku', english)).toBe('Parent SKU');
  });

  it('names the fields inside a reason', () => {
    expect(explainReason('It was edited later (PriceOverride, SortOrder).', arabic)).toBe('تم تعديله بعد ذلك (السعر الأساسي, الترتيب).');
    expect(explainReason('Its Sku is now used by another record.', english)).toContain('Its SKU is now used');
  });

  // Every sentence the server can give. One without Arabic would show up half-translated.
  it.each([
    'It was edited later (Sku).',
    'It was deleted later.',
    "Another part of this variant can't be restored: It was deleted later.",
    'The variant it was created with stays: Customers have ordered it. Deactivate or archive it instead.',
    'Something was added to it later (variant "X-1").',
    'It is still used by a product\'s filter values.',
    'The category it belongs to no longer exists.',
    'Its ProductId + Key is now used by another record "Duration".',
    'It would become its own parent.',
    'It would be on sale without a price.',
    'It would be on sale without an active, priced variant.',
    'It has stock codes. Deactivate or archive it instead.',
    'Customers have ordered it. Deactivate or archive it instead.',
    'The catalog changed after this restore was checked, so nothing was restored. Check it again to see what it would do now.',
    "2 records can't be restored, so nothing was. X-1: It was deleted later.",
    'The restore could not be completed, so nothing was changed.',
  ])('explains "%s" in both languages', (reason) => {
    expect(explainReason(reason, english)).not.toContain('ADMIN.');
    const text = explainReason(reason, arabic);
    expect(text).toMatch(/^[\u0600-\u06FF]/);
    expect(text).not.toContain('ADMIN.');
    expect(text).not.toContain('undefined');
  });

  it('shows an unknown reason as it came', () => {
    expect(explainReason('Something new happened.', arabic)).toBe('Something new happened.');
  });

  it('has the same page texts in both languages', () => {
    const texts = (file: typeof en | typeof ar) => {
      const { NAMES, FIELDS, RECORDS, ...page } = file.ADMIN.CATALOG_HISTORY as Record<string, unknown>;
      void NAMES, FIELDS, RECORDS;
      return Object.entries(page).flatMap(([k, v]) => (typeof v === 'string' ? [k] : Object.keys(v as object).map((x) => `${k}.${x}`)));
    };
    expect(texts(ar)).toEqual(texts(en));
  });
});
