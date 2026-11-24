export interface ProductDetailsTrustFeature {
  iconSrc: string;
  label: string;
}

export interface ProductDetailsRedeemStep {
  id: string;
  title: string;
  description: string;
}

export interface ProductDetailsItem {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  thumbnailUrl: string;
  galleryImages: readonly string[];
  rating?: number;
  reviewCount?: number;
  priceUsd: number;
  originalPriceUsd: number;
  discountLabel: string;
  categoryId: string;
  categoryName?: string;
  /** The category's own "Customer instructions" (set by the admin on the category, not this
   * product) — shown alongside the redeem steps when present. Raw HTML from a rich-text editor. */
  categoryInstructionsHtml?: string | null;
  /** The product's own "How to use" text (sanitized HTML from the admin editor); shown instead of the default redeem steps. */
  usageInstructionsHtml?: string | null;
  /** Extra text shown under the description (plan details, restrictions), in the shopper's language. */
  additionalDescription?: string | null;
  trustFeatures: readonly ProductDetailsTrustFeature[];
  redeemSteps: readonly ProductDetailsRedeemStep[];
  /** Null if already public; a future date if gated behind the Early Access membership benefit. */
  publicReleaseOnUtc: string | null;
  /** True if any membership plan restricts purchase of this product (Exclusive Products benefit). */
  isMembersOnly: boolean;
  /** True if the current viewer may purchase this product right now. */
  canPurchase: boolean;
  /** When isMembersOnly is true, the plan(s) that grant access — drives the upgrade CTA copy. */
  requiredPlanNames: readonly string[];
  /** Per-product text chosen in the admin (e.g. "+3 Elite points"). */
  badgeText?: string;
  /** The colour (#rrggbb) the admin gave the note under the price; unset = the store's default. */
  badgeColor?: string;
}
