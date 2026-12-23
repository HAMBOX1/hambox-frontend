import ar from '../../../../../public/assets/i18n/ar.json';
import en from '../../../../../public/assets/i18n/en.json';

const texts = (value: object, path = ''): [string, string][] =>
  Object.entries(value).flatMap(([key, v]) => (typeof v === 'string' ? [[path + key, v] as [string, string]] : texts(v, `${path}${key}.`)));
const holes = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort();

describe('import and export texts', () => {
  for (const group of ['CATALOG_IMPORT', 'CATALOG_EXPORT', 'IMPORT_RESULT', 'CATALOG_IMPORT_EXPORT_JOBS', 'CATALOG_SHEETS'] as const) {
    it(`${group} says the same things in both languages`, () => {
      const arabic = new Map(texts(ar.ADMIN[group]));
      const english = texts(en.ADMIN[group]);
      expect([...arabic.keys()].sort()).toEqual(english.map(([key]) => key).sort());
      expect(english.filter(([key, text]) => holes(text).join() !== holes(arabic.get(key)!).join())).toEqual([]);
    });
  }
});
