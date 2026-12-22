import { StorefrontVariantDto } from '../../catalog/models/inventory-api.model';
import { ProductDetailsItem } from '../models/product-details';
import { describeVariant } from './variant-content.util';

const product = { title: 'Card', description: 'About the card', galleryImages: ['/a.png', '/b.png'] } as unknown as ProductDetailsItem;
const variant = (over: Partial<StorefrontVariantDto>) => ({ id: 'v', ...over }) as StorefrontVariantDto;

describe('describeVariant', () => {
  it('reads like the product while the variant says nothing itself', () => {
    const expected = { title: 'Card', description: 'About the card', galleryImages: ['/a.png', '/b.png'], noteHtml: null };
    expect(describeVariant(product, null, 'en')).toEqual(expected);
    expect(describeVariant(product, variant({ nameEn: null, imageUrl: null }), 'en')).toEqual(expected);
  });

  it("uses the variant's own name, text and note in the language of the page", () => {
    const own = variant({ nameEn: 'Card 10', nameAr: 'بطاقة ١٠', descriptionEn: 'Ten', descriptionAr: 'عشرة', descriptionHtml: '<p>note</p>', descriptionHtmlAr: '<p>ملاحظة</p>' });
    expect(describeVariant(product, own, 'en')).toMatchObject({ title: 'Card 10', description: 'Ten', noteHtml: '<p>note</p>' });
    expect(describeVariant(product, own, 'ar')).toMatchObject({ title: 'بطاقة ١٠', description: 'عشرة', noteHtml: '<p>ملاحظة</p>' });
  });

  it('never shows an English name on the Arabic page, but keeps an English note', () => {
    expect(describeVariant(product, variant({ nameEn: 'Card 10', descriptionHtml: 'note' }), 'ar')).toMatchObject({ title: 'Card', noteHtml: 'note' });
  });

  it("puts the variant's picture first, once", () => {
    expect(describeVariant(product, variant({ imageUrl: '/b.png' }), 'en').galleryImages).toEqual(['/b.png', '/a.png']);
  });
});
