export interface VariantLimits {
  readonly maxPerOrder: number | null;
  readonly maxPerCustomerPerDay: number | null;
  readonly requiresManualReview: boolean;
  readonly exemptMembers: boolean;
}

/** What a variant says about itself. Null follows its product; an empty list means "none". */
export interface VariantContent {
  readonly nameEn: string | null;
  readonly nameAr: string | null;
  readonly descriptionEn: string | null;
  readonly descriptionAr: string | null;
  readonly additionalDescriptionAr: string | null;
  readonly imageUrl: string | null;
  readonly categoryId: string | null;
  readonly categoryIds: readonly string[] | null;
  readonly collectionIds: readonly string[] | null;
  /** The filters the variant answers itself. One that isn't here follows the product. */
  readonly filters: Readonly<Record<string, readonly string[]>> | null;
  readonly limits: VariantLimits | null;
}

export interface VariantContentDto {
  readonly variantId: string;
  readonly productId: string;
  readonly sku: string;
  readonly own: VariantContent;
  readonly inherited: VariantContent;
}

export type VariantContentField = Exclude<keyof VariantContent, 'filters'>;

const NO_LIMITS: VariantLimits = { maxPerOrder: null, maxPerCustomerPerDay: null, requiresManualReview: false, exemptMembers: false };

/** Switches one field between following the product and being the variant's own, starting from what it shows now. */
export function toggleOwn(own: VariantContent, inherited: VariantContent, field: VariantContentField, isOwn: boolean): VariantContent {
  if (!isOwn) {
    return { ...own, [field]: null };
  }
  const empty = field === 'limits' ? NO_LIMITS : field === 'categoryIds' || field === 'collectionIds' ? [] : field === 'categoryId' ? null : '';
  return { ...own, [field]: inherited[field] ?? empty };
}

export function setFilter(own: VariantContent, key: string, values: readonly string[] | null): VariantContent {
  const { [key]: _, ...others } = own.filters ?? {};
  return { ...own, filters: values === null ? others : { ...others, [key]: values } };
}
