export interface ProductOptionDto {
  readonly id: string;
  readonly optionGroupId: string;
  readonly value: string;
  readonly label: string;
  readonly sortOrder: number;
  readonly descriptionHtml?: string | null;
  /** Show this value's instructions directly on the product page (not behind the button). */
  readonly showDescriptionInline?: boolean;
}

export interface ProductOptionGroupDto {
  readonly id: string;
  readonly productId: string;
  readonly parentOptionId: string | null;
  readonly key: string;
  readonly displayName: string;
  readonly sortOrder: number;
  readonly isRequired: boolean;
  readonly options: readonly ProductOptionDto[];
  readonly descriptionHtml?: string | null;
  readonly showDescriptionInline?: boolean;
}

/** Matches backend `HAMBOX.Modules.Catalog.Domain.Enums.FulfillmentMode`. */
export type FulfillmentMode =
  | 'ManualOnly'
  | 'ManualFirst'
  | 'SupplierFirst'
  | 'SupplierOnly'
  | 'ChatDelivery'
  | 'Disabled';

export const FULFILLMENT_MODES: readonly FulfillmentMode[] = [
  'ManualOnly',
  'ManualFirst',
  'SupplierFirst',
  'SupplierOnly',
];

export interface ProductVariantDto {
  readonly id: string;
  readonly productId: string;
  readonly planId: string | null;
  readonly sku: string;
  readonly nameEn: string;
  readonly nameAr: string | null;
  readonly priceOverride: number | null;
  readonly comparePrice: number | null;
  /** What this variant costs to acquire — basis for the % markup helper on `priceOverride`/`memberPrice`. */
  readonly costPrice: number | null;
  /** Price charged at checkout to customers with an active ELITE subscription (when lower than the normal price). */
  readonly memberPrice: number | null;
  /** Charged instead of the normal price between these dates. */
  readonly salePrice?: number | null;
  readonly saleStartsOn?: string | null;
  readonly saleEndsOn?: string | null;
  readonly sortOrder: number;
  readonly status: string;
  readonly isVisible: boolean;
  readonly membershipPlanId: string | null;
  readonly lowStockThreshold: number;
  readonly availableStock: number;
  readonly reservedStock: number;
  readonly soldStock: number;
  readonly totalCodesCount: number;
  readonly isLowStock: boolean;
  readonly isOutOfStock: boolean;
  readonly optionIds: readonly string[];
  readonly fulfillmentMode: FulfillmentMode;
  /** Note shoppers see on the product page while this exact variant is selected. */
  readonly descriptionHtml?: string | null;
  readonly showDescriptionInline?: boolean;
  /** One option from every option group that applies to it: only complete variants can be sold or stocked. */
  readonly isComplete?: boolean;
  /** The groups a half-complete variant is still missing a choice for. */
  readonly missingGroups?: readonly string[] | null;
  /** The SKU of the earlier variant that has exactly the same options (a duplicate), if any. */
  readonly duplicateOfSku?: string | null;
}

export interface VariantCombinationDto {
  readonly optionIds: readonly string[];
  readonly labels: readonly string[];
  readonly exists: boolean;
}

export interface VariantCombinationsDto {
  readonly items: readonly VariantCombinationDto[];
  readonly existingCount: number;
  readonly missingCount: number;
}

export interface SetVariantDescriptionRequest {
  readonly descriptionHtml: string | null;
  readonly showDescriptionInline: boolean;
}

export interface SetVariantFulfillmentModeRequest {
  readonly fulfillmentMode: FulfillmentMode;
}

export interface InventorySupplierDto {
  readonly id: string;
  readonly companyName: string;
  readonly contactPerson: string | null;
  readonly email: string | null;
  readonly phone: string | null;
  readonly website: string | null;
  readonly country: string | null;
  readonly currency: string;
  readonly notes: string | null;
  readonly status: string;
}

export interface InventoryBatchDto {
  readonly id: string;
  readonly variantId: string;
  readonly supplierId: string | null;
  readonly name: string;
  readonly purchaseDate: string | null;
  readonly importDate: string;
  readonly currency: string;
  readonly purchaseCost: number;
  readonly expectedMargin: number | null;
  readonly notes: string | null;
  readonly totalCodes: number;
  readonly availableCodes: number;
  readonly reservedCodes: number;
  readonly soldCodes: number;
  readonly returnedCodes: number;
  readonly expiredCodes: number;
}

export interface DigitalInventoryCodeDto {
  readonly id: string;
  readonly variantId: string;
  readonly batchId: string;
  readonly supplierId: string | null;
  readonly digitalCode: string;
  readonly serialNumber: string | null;
  readonly status: string;
  readonly purchaseCost: number | null;
  readonly sellingPriceOverride: number | null;
  readonly currency: string;
  readonly expirationDate: string | null;
  readonly reservedOnUtc: string | null;
  readonly soldOnUtc: string | null;
  readonly lastStatusChangedOnUtc?: string | null;
  /** Why the code was marked Failed (e.g. rejected by the platform). */
  readonly failureReason?: string | null;
  readonly soldToUserId?: string | null;
}

export interface InventoryAuditLogDto {
  readonly id: string;
  readonly action: string;
  readonly productId: string | null;
  readonly variantId: string | null;
  readonly batchId: string | null;
  readonly codeId: string | null;
  readonly performedByUserId: string | null;
  readonly details: string | null;
  readonly occurredOnUtc: string;
}

export interface InventoryStatisticsDto {
  readonly available: number;
  readonly reserved: number;
  readonly sold: number;
  readonly expired: number;
  readonly lowStockVariants: number;
  readonly outOfStockVariants: number;
  /** Cost-derived figures are null unless the user holds Catalog.Inventory.ViewCosts. */
  readonly inventoryValue: number | null;
  readonly purchaseCost: number | null;
  readonly estimatedRevenue: number | null;
  readonly estimatedProfit: number | null;
}

export interface InventoryReservationDto {
  readonly id: string;
  readonly codeId: string;
  readonly variantId: string;
  readonly userId: string | null;
  readonly cartId: string | null;
  readonly expiresOnUtc: string;
  readonly isActive: boolean;
}

export interface StorefrontVariantDto {
  readonly id: string;
  readonly sku: string;
  readonly price: number;
  readonly comparePrice: number | null;
  readonly availableStock: number;
  readonly isLowStock: boolean;
  readonly isOutOfStock: boolean;
  readonly optionIds: readonly string[];
  readonly isCompleteCombination: boolean;
  readonly descriptionHtml?: string | null;
  readonly descriptionHtmlAr?: string | null;
  /** The variant's own name, text and picture; absent where it follows its product. */
  readonly nameEn?: string | null;
  readonly nameAr?: string | null;
  readonly descriptionEn?: string | null;
  readonly descriptionAr?: string | null;
  readonly imageUrl?: string | null;
  readonly showDescriptionInline?: boolean;
}

export interface StorefrontProductConfigurationDto {
  readonly productId: string;
  readonly basePrice: number;
  readonly optionGroups: readonly ProductOptionGroupDto[];
  readonly variants: readonly StorefrontVariantDto[];
  /** Settings → Inventory: whether listing cards may show a "Low stock" badge. Absent on older
   * API responses / test fixtures, which behave as true. */
  readonly showLowStockBadge?: boolean;
  /** Settings → Inventory: whether the product page may show its "only N left" message. */
  readonly showLowStockMessage?: boolean;
}

export interface GenerateProductVariantsResultDto {
  readonly createdCount: number;
  readonly preservedCount: number;
  readonly totalCombinations: number;
}

export interface BulkUpdateVariantsRequest {
  readonly variantIds: readonly string[];
  readonly priceOverride?: number | null;
  readonly status?: string | null;
}

export interface BulkVariantIdsRequest {
  readonly variantIds: readonly string[];
}

export interface BulkVariantsResultDto {
  readonly successCount: number;
  readonly errorCount: number;
  readonly errors: readonly string[];
  /** Populated only by bulk delete (empty for bulk duplicate) — the ids that were blocked. */
  readonly blockedVariantIds: readonly string[];
}

export interface CreateVariantRequest {
  readonly sku: string;
  readonly planId?: string | null;
  readonly priceOverride?: number | null;
  readonly comparePrice?: number | null;
  readonly sortOrder: number;
  readonly membershipPlanId?: string | null;
  readonly lowStockThreshold: number;
  readonly optionIds: readonly string[];
}

export interface CreateOptionGroupRequest {
  readonly key: string;
  readonly displayName: string;
  readonly sortOrder: number;
  readonly isRequired: boolean;
  readonly parentOptionId?: string | null;
}

export interface CreateOptionRequest {
  readonly value: string;
  readonly label: string;
  readonly sortOrder: number;
  readonly descriptionHtml?: string | null;
}

export interface CreateSupplierRequest {
  readonly companyName: string;
  readonly contactPerson?: string | null;
  readonly email?: string | null;
  readonly phone?: string | null;
  readonly website?: string | null;
  readonly country?: string | null;
  readonly currency: string;
  readonly notes?: string | null;
}

export interface CreateBatchRequest {
  readonly name: string;
  readonly supplierId?: string | null;
  readonly purchaseDate?: string | null;
  readonly currency: string;
  readonly purchaseCost: number;
  readonly expectedMargin?: number | null;
  readonly notes?: string | null;
}

/** One archived (deleted) inventory code. Owner-only data. */
export interface DeletedInventoryCodeDto {
  readonly id: string;
  readonly originalCodeId: string;
  readonly variantId: string;
  readonly batchId: string;
  readonly productId: string | null;
  readonly productName: string | null;
  readonly variantSku: string | null;
  readonly digitalCode: string;
  readonly serialNumber: string | null;
  readonly pin: string | null;
  readonly purchaseCost: number | null;
  readonly currency: string;
  readonly notes: string | null;
  readonly statusAtDeletion: string;
  readonly deletedOnUtc: string;
  readonly deletedByUserId: string | null;
  readonly reason: string;
}

export interface DeletedInventoryCodesPageDto {
  readonly items: readonly DeletedInventoryCodeDto[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface ImportCodesRequest {
  readonly codes: readonly string[];
  /** Optional internal note stored on every code in this import. */
  readonly note?: string | null;
}

export interface ImportCodeDuplicateDto {
  readonly code: string;
  readonly productName: string;
  readonly variantName: string;
  readonly batchName: string | null;
  /** The product the existing code lives in (null when it was deleted). */
  readonly productId?: string | null;
  /** When the existing code was added, and by which admin ("Name (email)"). */
  readonly addedOnUtc?: string | null;
  readonly addedBy?: string | null;
}

/** One line the import refused: position is 1-based in the submitted list; the code is masked. */
export interface ImportCodeRejectionDto {
  readonly position: number;
  readonly maskedCode: string;
  readonly reason: string;
  readonly detail: string;
}

export interface ImportCodesResultDto {
  readonly totalSubmitted: number;
  readonly importedCount: number;
  readonly duplicateCount: number;
  readonly invalidCount: number;
  readonly duplicates: readonly ImportCodeDuplicateDto[];
  /** Every refused line with its reason: duplicates, blanks and over-long lines. */
  readonly rejected?: readonly ImportCodeRejectionDto[] | null;
}

export interface UpdateVariantRequest {
  readonly sku: string;
  readonly planId?: string | null;
  readonly priceOverride?: number | null;
  readonly comparePrice?: number | null;
  readonly costPrice?: number | null;
  readonly memberPrice?: number | null;
  readonly sortOrder: number;
  readonly status: string;
  readonly isVisible: boolean;
  readonly membershipPlanId?: string | null;
  readonly lowStockThreshold: number;
  readonly optionIds: readonly string[];
}

export interface DuplicateVariantRequest {
  readonly skuSuffix?: string | null;
}

export interface UpdateOptionGroupRequest {
  readonly displayName: string;
  readonly sortOrder: number;
  readonly isRequired: boolean;
  readonly descriptionHtml?: string | null;
  readonly showDescriptionInline?: boolean;
}

export interface UpdateOptionRequest {
  readonly label: string;
  readonly sortOrder: number;
  readonly descriptionHtml?: string | null;
  readonly showDescriptionInline?: boolean;
}

export interface OptionGroupTemplateSummaryDto {
  readonly id: string;
  readonly name: string;
  readonly optionCount: number;
}

export interface OptionGroupTemplateOptionDto {
  readonly id: string;
  readonly value: string;
  readonly label: string;
  readonly sortOrder: number;
  readonly descriptionHtml: string | null;
}

export interface OptionGroupTemplateDto {
  readonly id: string;
  readonly name: string;
  readonly isRequiredDefault: boolean;
  readonly options: readonly OptionGroupTemplateOptionDto[];
}

export interface OptionGroupTemplateOptionInput {
  readonly value: string;
  readonly label: string;
  readonly sortOrder: number;
  readonly descriptionHtml?: string | null;
}

export interface SaveOptionGroupAsTemplateRequest {
  readonly name: string;
}

/** Creates an empty, product-independent template — see `CreateOptionGroupTemplateCommand`. */
export interface CreateOptionGroupTemplateRequest {
  readonly name: string;
  readonly isRequiredDefault: boolean;
}

export interface UpdateOptionGroupTemplateRequest {
  readonly name: string;
  readonly isRequiredDefault: boolean;
  readonly options: readonly OptionGroupTemplateOptionInput[];
}

export type ImportConflictResolution = 'AddSeparate' | 'Replace';

export interface ImportOptionGroupTemplateRequest {
  readonly templateId: string;
  readonly resolution: ImportConflictResolution;
  /** Only these template option IDs are attached to the product when provided (non-empty) — lets
   * an admin import a subset of a large master list (e.g. 5 of 190 countries) instead of getting
   * everything and deleting the rest afterward. Omitted/empty imports every option, unchanged. */
  readonly selectedOptionIds?: readonly string[];
}

export interface OptionDescriptionTemplateDto {
  readonly id: string;
  readonly name: string;
  readonly descriptionHtml: string;
}

export interface CreateOptionDescriptionTemplateRequest {
  readonly name: string;
  readonly descriptionHtml: string;
}

export interface UpdateOptionDescriptionTemplateRequest {
  readonly name: string;
  readonly descriptionHtml: string;
}

export interface ReorderIdsRequest {
  readonly orderedIds: readonly string[];
}

export interface BulkCodeIdsRequest {
  readonly codeIds: readonly string[];
}

export interface BulkCodeActionResultDto {
  readonly affected: number;
}

export interface RevealInventoryCodeDto {
  readonly digitalCode: string;
}

/** `type` is a stable machine key (e.g. "SoldInventoryCodes") mapped to i18n copy on the frontend. */
export interface VariantUsageItemDto {
  readonly type: string;
  readonly count: number;
}

export interface VariantUsageCategoryDto {
  readonly items: readonly VariantUsageItemDto[];
  readonly totalCount: number;
}

export interface VariantUsageDto {
  readonly variantId: string;
  readonly safeToRemove: VariantUsageCategoryDto;
  readonly safeToDetach: VariantUsageCategoryDto;
  readonly protectedHistory: VariantUsageCategoryDto;
  readonly canPermanentlyDelete: boolean;
}
