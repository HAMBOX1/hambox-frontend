import { PagedResult } from './category.model';

export type { PagedResult };

export type ProductStatus = 'Draft' | 'Active' | 'Inactive' | 'Archived';

/** Where `Product.displayImageUrl` was resolved from — see backend `ProductDisplayImageSource`. */
export type ProductDisplayImageSource = 'Product' | 'Category' | 'ParentCategory' | 'Placeholder';

export type ProductSortBy =
  | 'Newest'
  | 'Oldest'
  | 'Popular'
  | 'PriceAsc'
  | 'PriceDesc'
  | 'NameAsc'
  | 'NameDesc'
  | 'CategoryAsc'
  | 'CategoryDesc'
  | 'StatusAsc'
  | 'StatusDesc'
  | 'StockAsc'
  | 'StockDesc'
  | 'CostAsc'
  | 'CostDesc'
  | 'MarginAsc'
  | 'MarginDesc';

export interface ProductImage {
  readonly id: string;
  readonly url: string;
  readonly fileName: string;
  readonly contentType: string;
  readonly fileSizeBytes: number;
  readonly displayOrder: number;
  readonly isPrimary: boolean;
}

export interface Product {
  readonly id: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly descriptionAr: string;
  readonly descriptionEn: string;
  readonly price: number;
  readonly status: ProductStatus;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly categoryNameAr: string;
  /** The primary category's own customer-facing instructions (admin's "Customer instructions"
   * field on the category form), if set. Populated on detail reads only. */
  readonly categoryDescriptionHtml?: string | null;
  readonly additionalCategoryIds?: readonly string[];
  readonly collectionIds?: readonly string[];
  readonly primaryImageUrl?: string | null;
  /** The product's own public "How to use" text (sanitized HTML) - shown on its page instead of the default redeem steps. */
  readonly usageInstructionsHtml?: string | null;
  /** Extra text under the description (plan details, restrictions). */
  readonly additionalDescriptionEn?: string | null;
  readonly additionalDescriptionAr?: string | null;
  readonly images?: readonly ProductImage[] | null;
  readonly createdOnUtc?: string;
  readonly availableStock?: number;
  /** Resolved server-side (product image, else category image, else placeholder) — always
   * present on real API responses; optional here only so existing test fixtures still compile. */
  readonly displayImageUrl?: string;
  readonly displayImageSource?: ProductDisplayImageSource;
  /** Null if already public; a future date if gated behind the Early Access membership benefit. */
  readonly publicReleaseOnUtc?: string | null;
  /** True if any membership plan restricts purchase of this product (Exclusive Products benefit). */
  readonly isMembersOnly?: boolean;
  /** True if the current viewer may purchase this product right now — both the membership
   * restriction and the release-date gate are satisfied. Defaults true for existing test fixtures. */
  readonly canPurchase?: boolean;
  /** When isMembersOnly is true, the plan(s) that grant access — drives the upgrade CTA copy. */
  readonly requiredPlanNames?: readonly string[] | null;
  /** Admin-only (null for anonymous/storefront callers): who last edited this product's own fields. */
  readonly lastEditedByName?: string | null;
  /** Admin-only (null for anonymous/storefront callers): when the product was last edited. */
  readonly lastEditedOnUtc?: string | null;
  /** True if at least one variant is fulfilled manually over a support chat (On-Delivery) rather
   * than an instant digital code. */
  readonly hasChatDeliveryVariant?: boolean;
  /** Admin-only cost / sale / member price ranges across the product's variants (null for storefront callers). */
  readonly priceTiers?: ProductPriceTiers | null;
  /** Number of non-deleted variants — drives whether the catalog list's one-click "set as
   * On-Delivery" action is offered (only for 0 or 1 variant). */
  readonly variantCount?: number;
  /** Set when this product is parked as a duplicate pending merge into another product (see
   * the Merge Products feature) — null/undefined otherwise. Admin-only, only populated when the
   * "Pending Merge" tab is active. */
  readonly pendingMergeIntoProductId?: string | null;
  /** Display name of `pendingMergeIntoProductId`'s product. */
  readonly pendingMergeIntoProductName?: string | null;
  /** Admin-only personal bookmark for quickly finding this product again — never shown to
   * anonymous/storefront callers. */
  readonly isFavorite?: boolean;
  /** The lowest-sort-order non-deleted variant's SKU, for display only — there is no "default
   * variant" concept, so this is just a representative value. Null if the product has no variants.
   * Admin-only, like `priceTiers`. */
  readonly representativeSku?: string | null;
  /** Short text (e.g. "+3 Elite points") shown on the storefront card and page; null = none. */
  readonly badgeTextEn?: string | null;
  readonly badgeTextAr?: string | null;
  /** The colour (#rrggbb) of the note under the price; null keeps the store's default green. */
  readonly badgeColor?: string | null;
  /** The admin marked this product as a parent: a doorway to its variants (no price / stock / Add to cart of its own). */
  readonly isParentProduct?: boolean;
  /** The variants that answer the customer's filters; absent when no filter asks anything of the variants. */
  readonly matchingVariantIds?: readonly string[] | null;
}

export interface ProductPriceTiers {
  readonly costMin: number | null;
  readonly costMax: number | null;
  readonly saleMin: number | null;
  readonly saleMax: number | null;
  readonly memberMin: number | null;
  readonly memberMax: number | null;
  /** The product's own price; `product.price` can be a supplier-derived one. */
  readonly basePrice?: number | null;
  /** The Sale price (`saleMin`/`saleMax` above are the Normal price: the names are older than the Sale price). */
  readonly promoMin?: number | null;
  readonly promoMax?: number | null;
  readonly promoStartsOn?: string | null;
  readonly promoEndsOn?: string | null;
  readonly promoDatesVary?: boolean;
  readonly compareMin?: number | null;
  readonly compareMax?: number | null;
  /** Margins in percent, worked out variant by variant; null without permission to see costs. */
  readonly marginMin?: number | null;
  readonly marginMax?: number | null;
  readonly promoMarginMin?: number | null;
  readonly promoMarginMax?: number | null;
  readonly memberMarginMin?: number | null;
  readonly memberMarginMax?: number | null;
}

/** One tile of the admin image library — a product image, or (imageId null) a product that has none. */
export interface ProductImageLibraryItem {
  readonly imageId: string | null;
  readonly productId: string;
  readonly productName: string;
  readonly categoryName: string;
  readonly imageUrl: string | null;
  readonly isPrimary: boolean;
  readonly displayOrder: number;
  readonly fileSizeBytes: number;
}

export interface ProductImageLibraryPage {
  readonly items: readonly ProductImageLibraryItem[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface ProductImageLibraryQuery {
  readonly searchTerm?: string;
  readonly categoryId?: string;
  readonly withoutImages?: boolean;
  readonly page: number;
  readonly pageSize: number;
}

export interface ApplyImageResult {
  readonly applied: number;
  readonly skipped: number;
}

export interface CreateProductRequest {
  readonly nameAr: string;
  readonly nameEn: string;
  readonly descriptionAr: string;
  readonly descriptionEn: string;
  readonly price: number;
  readonly categoryId: string;
  readonly additionalCategoryIds?: readonly string[];
  readonly collectionIds?: readonly string[];
  readonly publicReleaseOnUtc?: string | null;
}

export interface UpdateProductRequest {
  readonly nameAr: string;
  readonly nameEn: string;
  readonly descriptionAr: string;
  readonly descriptionEn: string;
  readonly price: number;
  readonly categoryId: string;
  readonly status: ProductStatus;
  readonly additionalCategoryIds?: readonly string[];
  readonly collectionIds?: readonly string[];
  readonly publicReleaseOnUtc?: string | null;
}

export interface ProductAssetFile {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  readonly file?: File;
  readonly previewUrl?: string;
  readonly persisted?: boolean;
  readonly isPrimary?: boolean;
  readonly contentType?: string;
}

export interface ProductDraftFormSnapshot {
  readonly nameEn: string;
  readonly nameAr: string;
  readonly descriptionEn: string;
  readonly descriptionAr: string;
  readonly price: number;
  readonly categoryId: string;
  readonly additionalCategoryIds: readonly string[];
  readonly collectionIds: readonly string[];
  readonly publicReleaseOnUtc: string | null;
}

export interface ProductListQuery {
  readonly pageNumber: number;
  readonly pageSize: number;
  readonly searchTerm?: string;
  readonly status?: ProductStatus;
  readonly categoryId?: string;
  readonly sortBy?: ProductSortBy;
  readonly attributes?: Readonly<Record<string, readonly string[]>>;
  /** Price range in USD (the stored base currency); the server compares it with each product's cheapest selling price. */
  readonly minPrice?: number;
  readonly maxPrice?: number;
  readonly collectionId?: string;
  /** Read the filters the way the store does, also for a signed-in admin. */
  readonly storefront?: boolean;
  readonly categoryIds?: readonly string[];
  readonly inStockOnly?: boolean;
  readonly section?: string;
  /** Narrows to exactly this id set — populated only by the Supplier Mapping filter, which resolves
   * matching ids from the Suppliers module first (see `ProductCatalogFacade.setSupplierMappingFilter`). */
  readonly productIds?: readonly string[];
  /** When true, shows only products parked as a pending merge (orthogonal to `status`) — powers
   * the catalog page's "Pending Merge" tab. Admin-only; ignored for anonymous/storefront callers. */
  readonly pendingMergeOnly?: boolean;
  /** When true, shows only products the admin has starred (orthogonal to `status`) — powers the
   * catalog page's "Favorites" tab. Admin-only; ignored for anonymous/storefront callers. */
  readonly favoritesOnly?: boolean;
}

/** What is chosen on the store. */
export interface StorefrontFilterQuery {
  /** Filters that came with a menu link. */
  readonly pinned?: readonly string[];
  readonly searchTerm?: string;
  readonly categoryIds?: readonly string[];
  readonly attributes?: Readonly<Record<string, readonly string[]>>;
  /** Prices in USD. */
  readonly minPrice?: number;
  readonly maxPrice?: number;
  readonly inStockOnly?: boolean;
  readonly section?: string;
}

/** The whole filter panel for one selection, worked out together so its numbers agree. */
export interface StorefrontFilterPanel {
  readonly groups: readonly ProductFacetGroup[];
  /** The choices that still apply; the server dropped the others. */
  readonly appliedAttributes: Readonly<Record<string, readonly string[]>>;
  /** The categories with something on sale, and how many products each has under the other choices. */
  readonly categories: readonly { readonly id: string; readonly count: number }[];
  readonly resultCount: number;
  readonly minPrice: number | null;
  readonly maxPrice: number | null;
}

/** One global option-group facet (e.g. Platform), deduplicated across every product. */
export interface ProductFacetGroup {
  readonly key: string;
  readonly displayName: string;
  readonly displayNameAr?: string | null;
  readonly options: readonly ProductFacetOption[];
  /** False for a filter that allows one value at a time. */
  readonly isMultiSelect?: boolean;
  readonly defaultExpanded?: boolean;
  readonly isCustom?: boolean;
  readonly isSearchable?: boolean;
}

export interface ProductFacetOption {
  readonly value: string;
  readonly label: string;
  readonly labelAr?: string | null;
  readonly count: number;
}

/** Either an explicit set of product ids, or (when `selectAllMatching` is true) the current list
 * filter, resolved server-side — lets "select all matching filter" scale past the loaded page. */
export interface ProductBulkSelection {
  readonly productIds?: readonly string[];
  readonly searchTerm?: string;
  readonly status?: ProductStatus;
  readonly categoryId?: string;
  readonly collectionId?: string;
  readonly selectAllMatching: boolean;
}

/** Discriminator for `ProductApiService.bulkProducts` — see backend `BulkProductsRequest` doc comment. */
export type BulkProductAction =
  | 'publish'
  | 'unpublish'
  | 'archive'
  | 'change-category'
  | 'adjust-price'
  | 'assign-collection'
  | 'remove-collection'
  | 'set-fulfillment'
  | 'set-margin'
  | 'set-badge'
  | 'set-old-price'
  | 'set-purchase-controls';

/** Fulfillment modes the bulk "delivery" action offers (backend `FulfillmentMode` names). */
export type BulkFulfillmentMode = 'ChatDelivery' | 'ManualOnly' | 'SupplierOnly';

export type PriceAdjustmentMode = 'IncreasePercent' | 'DecreasePercent' | 'SetFixed';

export interface BulkProductsResult {
  readonly successCount: number;
  readonly errorCount: number;
  readonly errors: readonly string[];
}

/** Merges `sourceProductIds` into `targetProductId`: each source becomes a variant of the target
 * (keeping its own price) and is then removed from the catalog. See backend `MergeProductsCommand`. */
export interface MergeProductsRequest {
  readonly targetProductId: string;
  readonly sourceProductIds: readonly string[];
  readonly confirmStockLoss: boolean;
  /** Optional per-source variant name (keyed by source product id); defaults to the source product's name. */
  readonly variantLabels?: Readonly<Record<string, string>>;
}

export interface MergeProductsResult {
  readonly targetProductId: string;
  readonly createdVariantIds: readonly string[];
  readonly mergedSourceCount: number;
}

/** Marks a product as a duplicate pending merge into `targetProductId` — see backend
 * `SetPendingMergeCommand`. Unlike `MergeProductsRequest`, nothing is touched yet: no variant is
 * created and no stock is lost. */
export interface SetPendingMergeRequest {
  readonly targetProductId: string;
}

/** Product counts per status, scoped by the current search/category/collection filter but not by
 * status itself — badges the catalog page's status tabs. See backend `GetProductStatusCountsQuery`. */
export interface ProductStatusCounts {
  readonly all: number;
  readonly draft: number;
  readonly active: number;
  readonly inactive: number;
  readonly archived: number;
  readonly pendingMerge: number;
  readonly favorites: number;
}

export interface ProductInventoryPlaceholders {
  readonly liveStock: string;
  readonly avgMargin: string;
  readonly internalSku: string;
  readonly catalogStatus: string;
  readonly lastRestock: string;
  readonly source: string;
}

export const DEFAULT_PRODUCT_INVENTORY_PLACEHOLDERS: ProductInventoryPlaceholders = {
  liveStock: '—',
  avgMargin: '—',
  internalSku: 'Pending assignment',
  catalogStatus: 'Awaiting sync',
  lastRestock: '—',
  source: 'Manual Bulk',
};
