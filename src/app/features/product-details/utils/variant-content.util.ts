import { StorefrontVariantDto } from '../../catalog/models/inventory-api.model';
import { ProductDetailsItem } from '../models/product-details';

export interface VariantContentView {
  readonly title: string;
  readonly description: string;
  readonly galleryImages: readonly string[];
  readonly noteHtml: string | null;
}

/** What the page says about the chosen variant: its own name, text and picture where it has them, the product's otherwise. */
export function describeVariant(product: ProductDetailsItem, variant: StorefrontVariantDto | null, language: string): VariantContentView {
  const arabic = language === 'ar';
  const picture = variant?.imageUrl;
  return {
    title: (arabic ? variant?.nameAr : variant?.nameEn) || product.title,
    description: (arabic ? variant?.descriptionAr : variant?.descriptionEn) || product.description,
    galleryImages: picture ? [picture, ...product.galleryImages.filter((image) => image !== picture)] : product.galleryImages,
    noteHtml: (arabic ? variant?.descriptionHtmlAr : null) || variant?.descriptionHtml || null,
  };
}
