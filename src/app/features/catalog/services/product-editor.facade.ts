import { computed, inject, Injectable, signal } from '@angular/core';

import { firstValueFrom } from 'rxjs';



import { ApiError, parseApiError } from '../../../core/models/api-error.model';

import { CategoryOption } from '../models/category.model';

import { CollectionOption } from '../models/collection.model';

import { isVariantLive } from '../utils/variant-status.utils';

import {

  CreateProductRequest,

  Product,

  ProductDraftFormSnapshot,

  ProductImage,

  ProductStatus,

  UpdateProductRequest,

} from '../models/product.model';

import {

  CreateBatchRequest,

  CreateOptionGroupRequest,

  CreateOptionRequest,

  CreateSupplierRequest,

  CreateVariantRequest,

  DigitalInventoryCodeDto,

  FulfillmentMode,

  GenerateProductVariantsResultDto,

  ImportCodesResultDto,

  InventoryAuditLogDto,

  BulkUpdateVariantsRequest,

  BulkVariantsResultDto,

  InventoryBatchDto,

  InventoryStatisticsDto,

  InventorySupplierDto,

  ImportConflictResolution,

  CreateOptionDescriptionTemplateRequest,

  CreateOptionGroupTemplateRequest,

  ImportOptionGroupTemplateRequest,

  OptionDescriptionTemplateDto,

  OptionGroupTemplateDto,

  OptionGroupTemplateSummaryDto,

  ProductOptionGroupDto,

  ProductVariantDto,

  SaveOptionGroupAsTemplateRequest,

  UpdateOptionDescriptionTemplateRequest,

  UpdateOptionGroupRequest,

  UpdateOptionGroupTemplateRequest,

  UpdateOptionRequest,

  UpdateVariantRequest,

  VariantUsageDto,

} from '../models/inventory-api.model';

import { CategoryApiService } from './category-api.service';

import { CollectionApiService } from './collection-api.service';

import { InventoryApiService } from './inventory-api.service';

import { ProductApiService } from './product-api.service';



const CATEGORY_PAGE_SIZE = 100;

const COLLECTION_PAGE_SIZE = 200;

const DEFAULT_CODE_PAGE_SIZE = 25;



export interface CodeListFilters {

  readonly status?: string;

  readonly searchTerm?: string;

  readonly pageNumber?: number;

  readonly pageSize?: number;

}



@Injectable()

export class ProductEditorFacade {

  private readonly productApi = inject(ProductApiService);

  private readonly categoryApi = inject(CategoryApiService);

  private readonly collectionApi = inject(CollectionApiService);

  private readonly inventoryApi = inject(InventoryApiService);



  private readonly productState = signal<Product | null>(null);

  private readonly imagesState = signal<readonly ProductImage[]>([]);

  private readonly categoriesState = signal<readonly CategoryOption[]>([]);

  private readonly collectionsState = signal<readonly CollectionOption[]>([]);

  private readonly variantsState = signal<readonly ProductVariantDto[]>([]);

  private readonly optionGroupsState = signal<readonly ProductOptionGroupDto[]>([]);

  private readonly statisticsState = signal<InventoryStatisticsDto | null>(null);

  private readonly variantGenerationState = signal<GenerateProductVariantsResultDto | null>(null);

  private readonly variantSyncErrorState = signal<string | null>(null);

  private readonly batchesState = signal<readonly InventoryBatchDto[]>([]);

  private readonly codesState = signal<readonly DigitalInventoryCodeDto[]>([]);

  private readonly selectedVariantIdState = signal<string | null>(null);

  private readonly selectedBatchIdState = signal<string | null>(null);

  private readonly codesPageState = signal(1);

  private readonly codesPageSizeState = signal(DEFAULT_CODE_PAGE_SIZE);

  private readonly codesHasMoreState = signal(false);

  private readonly auditLogsState = signal<readonly InventoryAuditLogDto[]>([]);

  private readonly auditLogsLoadingState = signal(false);

  private readonly suppliersState = signal<readonly InventorySupplierDto[]>([]);

  private readonly suppliersLoadingState = signal(false);

  private suppliersLoaded = false;

  private draftCreationInFlight: Promise<string | null> | null = null;

  private readonly loadingState = signal(false);

  private readonly inventoryLoadingState = signal(false);

  private readonly categoriesLoadingState = signal(false);

  private readonly collectionsLoadingState = signal(false);

  private readonly errorState = signal<string | null>(null);

  private readonly submittingState = signal(false);

  private readonly submitErrorState = signal<string | null>(null);

  /** Scoped to the "reusable option group template" dialogs (save/edit/delete/import) —
   * deliberately NOT `errorState`, which `product-edit-page` treats as fatal and replaces the
   * entire page with a full-page error alert for. A duplicate-name rejection is a recoverable,
   * dialog-local validation message, not a page-load failure. */
  private readonly templateActionErrorState = signal<string | null>(null);

  /** The "Manage saved descriptions" dialog is triggered from deep inside the recursive
   * `ProductOptionGroupNodeComponent` tree but rendered once at the panel level (like
   * `OptionGroupTemplateManagerComponent`) — the facade is the shared coordination point so every
   * node's trigger opens the same single dialog instance instead of each spawning its own. */
  private readonly descriptionTemplateManagerOpenState = signal(false);

  /** Scoped to option-group/option delete failures (e.g. "still in use, clean up or archive
   * first") — deliberately NOT `errorState`, which `product-edit-page` treats as fatal and
   * replaces the entire editor with a full-page error for. Rejecting a delete because a variant
   * still has removable/protected data is an expected, recoverable outcome, not a page-load
   * failure. */
  private readonly optionActionErrorState = signal<string | null>(null);



  readonly product = this.productState.asReadonly();

  readonly images = this.imagesState.asReadonly();

  readonly categories = this.categoriesState.asReadonly();

  readonly collections = this.collectionsState.asReadonly();

  readonly collectionsLoading = this.collectionsLoadingState.asReadonly();

  readonly variants = this.variantsState.asReadonly();

  /** Canonical "variant count" — every non-deleted variant, any status. The single source of truth for the Edit Product header. */
  readonly totalVariantCount = computed(() => this.variantsState().length);

  /** Active + visible subset, i.e. sellable on the storefront right now — shown alongside the total so the two never look like a disagreement. */
  readonly activeVariantCount = computed(() => this.variantsState().filter(isVariantLive).length);

  readonly optionGroups = this.optionGroupsState.asReadonly();

  readonly statistics = this.statisticsState.asReadonly();

  readonly variantGenerationResult = this.variantGenerationState.asReadonly();

  readonly variantSyncError = this.variantSyncErrorState.asReadonly();

  readonly batches = this.batchesState.asReadonly();

  readonly codes = this.codesState.asReadonly();

  readonly loading = this.loadingState.asReadonly();

  readonly inventoryLoading = this.inventoryLoadingState.asReadonly();

  readonly categoriesLoading = this.categoriesLoadingState.asReadonly();

  readonly error = this.errorState.asReadonly();

  /** True only when the editor itself could not be loaded; a failed action (import, delete…) must not hide the editor. */
  private readonly loadFailedState = signal(false);

  readonly loadFailed = this.loadFailedState.asReadonly();

  readonly submitting = this.submittingState.asReadonly();

  readonly templateActionError = this.templateActionErrorState.asReadonly();

  readonly descriptionTemplateManagerOpen = this.descriptionTemplateManagerOpenState.asReadonly();

  readonly optionActionError = this.optionActionErrorState.asReadonly();

  readonly submitError = this.submitErrorState.asReadonly();

  readonly selectedVariantId = this.selectedVariantIdState.asReadonly();

  readonly selectedBatchId = this.selectedBatchIdState.asReadonly();

  readonly codesPage = this.codesPageState.asReadonly();

  readonly codesPageSize = this.codesPageSizeState.asReadonly();

  readonly codesHasMore = this.codesHasMoreState.asReadonly();

  readonly auditLogs = this.auditLogsState.asReadonly();

  readonly auditLogsLoading = this.auditLogsLoadingState.asReadonly();

  readonly suppliers = this.suppliersState.asReadonly();

  readonly suppliersLoading = this.suppliersLoadingState.asReadonly();



  readonly productId = computed(() => this.productState()?.id ?? null);

  readonly formSnapshot = computed<ProductDraftFormSnapshot | null>(() => {

    const product = this.productState();

    if (!product) {

      return null;

    }



    return {

      nameEn: product.nameEn,

      nameAr: product.nameAr,

      descriptionEn: product.descriptionEn,

      descriptionAr: product.descriptionAr,

      price: product.price,

      categoryId: product.categoryId,

      additionalCategoryIds: product.additionalCategoryIds ?? [],

      collectionIds: product.collectionIds ?? [],

      publicReleaseOnUtc: product.publicReleaseOnUtc ?? null,

    };

  });



  readonly selectedVariant = computed(() => {

    const id = this.selectedVariantIdState();

    return this.variantsState().find((variant) => variant.id === id) ?? null;

  });



  readonly selectedBatch = computed(() => {

    const id = this.selectedBatchIdState();

    return this.batchesState().find((batch) => batch.id === id) ?? null;

  });



  /**
   * Silently creates the Draft product behind a brand-new "Create Product" page the moment the
   * admin has entered enough to save (name + category — the backend's minimum valid product).
   * Idempotent and dedupes concurrent callers so rapid typing can't create two products.
   */
  async createDraft(input: CreateProductRequest): Promise<string | null> {
    const existingId = this.productId();
    if (existingId) {
      return existingId;
    }

    if (this.draftCreationInFlight) {
      return this.draftCreationInFlight;
    }

    // Carry everything already typed into the draft, so the form that re-binds to the saved
    // product does not wipe the price/description the admin entered before choosing a category.
    const request: CreateProductRequest = input;

    this.draftCreationInFlight = (async () => {
      try {
        const id = await firstValueFrom(this.productApi.createProduct(request));
        const product = await firstValueFrom(this.productApi.getProductById(id));

        this.productState.set({ ...product, images: [] });
        this.imagesState.set([]);
        this.variantsState.set([]);
        this.optionGroupsState.set([]);
        this.statisticsState.set(null);

        return id;
      } catch (error) {
        this.errorState.set(this.toErrorMessage(error, 'Failed to create product.'));
        return null;
      }
    })();

    try {
      return await this.draftCreationInFlight;
    } finally {
      this.draftCreationInFlight = null;
    }
  }

  async load(productId: string): Promise<void> {

    this.loadingState.set(true);

    this.errorState.set(null);

    this.loadFailedState.set(false);



    try {

      const [product, images, variants, optionGroups, statistics] = await Promise.all([

        firstValueFrom(this.productApi.getProductById(productId)),

        firstValueFrom(this.productApi.getProductImages(productId)),

        firstValueFrom(this.inventoryApi.getProductVariants(productId)),

        firstValueFrom(this.inventoryApi.getOptionGroups(productId)),

        firstValueFrom(this.inventoryApi.getStatistics(productId)),

      ]);

      await this.loadCategories();

      await this.loadCollections();



      if (product.status === 'Active' && variants.some((variant) => variant.status !== 'Active')) {

        await firstValueFrom(this.inventoryApi.activateProductVariants(productId));

        await this.reloadInventory(productId);

      }



      this.productState.set({ ...product, images });

      this.imagesState.set(images);

      this.variantsState.set(variants);

      this.optionGroupsState.set(optionGroups);

      this.statisticsState.set(statistics);



      if (variants.length > 0) {

        const firstVariantId = this.selectedVariantIdState() ?? variants[0].id;

        await this.selectVariant(firstVariantId);

      } else {

        this.selectedVariantIdState.set(null);

        this.selectedBatchIdState.set(null);

        this.batchesState.set([]);

        this.codesState.set([]);

      }

    } catch (error) {

      this.productState.set(null);

      this.imagesState.set([]);

      this.variantsState.set([]);

      this.optionGroupsState.set([]);

      this.statisticsState.set(null);

      this.errorState.set(this.toErrorMessage(error, 'Failed to load product editor.'));

      this.loadFailedState.set(true);

    } finally {

      this.loadingState.set(false);

    }

  }



  async selectVariant(variantId: string, filters?: CodeListFilters): Promise<void> {

    this.selectedVariantIdState.set(variantId);

    this.auditLogsState.set([]);

    this.inventoryLoadingState.set(true);



    const pageNumber = filters?.pageNumber ?? this.codesPageState();

    const pageSize = filters?.pageSize ?? this.codesPageSizeState();



    try {

      const [batches, codes, statistics] = await Promise.all([

        firstValueFrom(this.inventoryApi.getBatches(variantId)),

        firstValueFrom(

          this.inventoryApi.getCodes(

            variantId,

            pageNumber,

            pageSize,

            filters?.status,

            filters?.searchTerm,

          ),

        ),

        this.productId()

          ? firstValueFrom(this.inventoryApi.getStatistics(this.productId()!, variantId))

          : Promise.resolve(null),

      ]);



      this.batchesState.set(batches);

      this.codesState.set(codes);

      this.codesPageState.set(pageNumber);

      this.codesPageSizeState.set(pageSize);

      this.codesHasMoreState.set(codes.length >= pageSize);



      const currentBatchId = this.selectedBatchIdState();

      if (batches.length === 0) {

        this.selectedBatchIdState.set(null);

      } else if (!currentBatchId || !batches.some((batch) => batch.id === currentBatchId)) {

        this.selectedBatchIdState.set(batches[0].id);

      }



      if (statistics) {

        this.statisticsState.set(statistics);

      }

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to load variant inventory.'));

    } finally {

      this.inventoryLoadingState.set(false);

    }

  }



  selectBatch(batchId: string): void {

    this.selectedBatchIdState.set(batchId);

  }

  /** Lazy — only fetched when the owner opens the History panel for the selected variant, not on every variant switch. */
  async loadAuditLogs(variantId: string): Promise<void> {
    this.auditLogsLoadingState.set(true);
    try {
      const logs = await firstValueFrom(this.inventoryApi.getAuditLogs(variantId));
      this.auditLogsState.set(logs);
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to load history.'));
    } finally {
      this.auditLogsLoadingState.set(false);
    }
  }

  /** Lazy and fetched once — only needed by the Advanced import panel / history detail, which most admins never open. */
  async loadSuppliers(): Promise<void> {
    if (this.suppliersLoaded) {
      return;
    }

    this.suppliersLoadingState.set(true);
    try {
      const suppliers = await firstValueFrom(this.inventoryApi.getSuppliers(1, 200));
      this.suppliersState.set(suppliers);
      this.suppliersLoaded = true;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to load suppliers.'));
    } finally {
      this.suppliersLoadingState.set(false);
    }
  }



  async updateProduct(request: UpdateProductRequest): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    this.submittingState.set(true);

    this.submitErrorState.set(null);



    try {

      await firstValueFrom(this.productApi.updateProduct(productId, request));

      const [product, images] = await Promise.all([

        firstValueFrom(this.productApi.getProductById(productId)),

        firstValueFrom(this.productApi.getProductImages(productId)),

      ]);

      this.productState.set({ ...product, images });

      this.imagesState.set(images);

      return true;

    } catch (error) {

      this.submitErrorState.set(this.toErrorMessage(error, 'Failed to update product.'));

      return false;

    } finally {

      this.submittingState.set(false);

    }

  }



  async updateStatus(status: ProductStatus): Promise<boolean> {

    const current = this.product()?.status;

    if (!current) {

      return false;

    }



    if (current === status) {

      return true;

    }



    switch (status) {

      case 'Active':

        return this.publishProduct();

      case 'Inactive':

        return this.deactivateProduct();

      case 'Archived':

        return this.archiveProduct();

      case 'Draft': {

        const snapshot = this.formSnapshot();

        if (!snapshot) {

          return false;

        }



        return this.updateProduct({ ...snapshot, status: 'Draft' });

      }

      default:

        return false;

    }

  }



  /** Early Access membership benefit: null makes the product public as soon as it's Active. */
  async updateReleaseDate(publicReleaseOnUtc: string | null): Promise<boolean> {
    const snapshot = this.formSnapshot();
    const status = this.product()?.status;
    if (!snapshot || !status) {
      return false;
    }

    return this.updateProduct({ ...snapshot, status, publicReleaseOnUtc });
  }

  async publishProduct(): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    const published = await this.runProductAction(
      () => firstValueFrom(this.productApi.publishProduct(productId)),
      'Failed to publish product.',
    );

    if (published) {

      try {

        await firstValueFrom(this.inventoryApi.activateProductVariants(productId));

        await this.reloadInventory(productId);

      } catch {

        // Product published; variant activation is best-effort for legacy draft rows.

      }

    }



    return published;

  }



  async deactivateProduct(): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    return this.runProductAction(() => firstValueFrom(this.productApi.deactivateProduct(productId)), 'Failed to deactivate product.');

  }



  async archiveProduct(): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    return this.runProductAction(() => firstValueFrom(this.productApi.archiveProduct(productId)), 'Failed to archive product.');

  }



  async restoreProduct(): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    return this.runProductAction(() => firstValueFrom(this.productApi.restoreProduct(productId)), 'Failed to restore product.');

  }



  async duplicateProduct(nameSuffix?: string | null): Promise<string | null> {

    const productId = this.productId();

    if (!productId) {

      return null;

    }



    try {

      return await firstValueFrom(this.productApi.duplicateProduct(productId, nameSuffix));

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to duplicate product.'));

      return null;

    }

  }



  async deleteProduct(): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    try {

      await firstValueFrom(this.productApi.deleteProduct(productId));

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to delete product.'));

      return false;

    }

  }



  async createOptionGroup(request: CreateOptionGroupRequest): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    try {

      await firstValueFrom(this.inventoryApi.createOptionGroup(productId, request));

      await this.syncVariants(productId);

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to create option group.'));

      return false;

    }

  }



  async updateOptionGroup(groupId: string, request: UpdateOptionGroupRequest): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    try {

      await firstValueFrom(this.inventoryApi.updateOptionGroup(groupId, request));

      await this.syncVariants(productId);

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to update option group.'));

      return false;

    }

  }



  async deleteOptionGroup(groupId: string, force = false): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }

    this.optionActionErrorState.set(null);

    try {

      await firstValueFrom(this.inventoryApi.deleteOptionGroup(groupId, force));

      await this.syncVariants(productId);

      return true;

    } catch (error) {

      this.optionActionErrorState.set(this.toErrorMessage(error, 'Failed to delete option group.'));

      return false;

    }

  }



  async reorderOptionGroups(orderedIds: readonly string[]): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    try {

      await firstValueFrom(this.inventoryApi.reorderOptionGroups(productId, { orderedIds }));

      await this.syncVariants(productId);

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to reorder option groups.'));

      return false;

    }

  }



  async createOption(groupId: string, request: CreateOptionRequest): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    try {

      await firstValueFrom(this.inventoryApi.createOption(groupId, request));

      await this.syncVariants(productId);

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to create option.'));

      return false;

    }

  }



  async updateOption(optionId: string, request: UpdateOptionRequest): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    try {

      await firstValueFrom(this.inventoryApi.updateOption(optionId, request));

      await this.syncVariants(productId);

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to update option.'));

      return false;

    }

  }



  /** Hide / show an option value (deactivates / reactivates its variants) — the safe alternative to deleting. */
  async setOptionVisibility(optionId: string, visible: boolean): Promise<boolean> {
    const productId = this.productId();
    if (!productId) {
      return false;
    }

    this.optionActionErrorState.set(null);
    try {
      await firstValueFrom(this.inventoryApi.setOptionVisibility(optionId, visible));
      await this.syncVariants(productId);
      return true;
    } catch (error) {
      this.optionActionErrorState.set(this.toErrorMessage(error, 'Could not change this option.'));
      return false;
    }
  }

  async deleteOption(optionId: string, force = false): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }

    this.optionActionErrorState.set(null);

    try {

      await firstValueFrom(this.inventoryApi.deleteOption(optionId, force));

      await this.syncVariants(productId);

      return true;

    } catch (error) {

      this.optionActionErrorState.set(this.toErrorMessage(error, 'Failed to delete option.'));

      return false;

    }

  }



  async reorderOptions(groupId: string, orderedIds: readonly string[]): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    try {

      await firstValueFrom(this.inventoryApi.reorderOptions(groupId, { orderedIds }));

      await this.syncVariants(productId);

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to reorder options.'));

      return false;

    }

  }

  async searchOptionGroupTemplates(search: string): Promise<OptionGroupTemplateSummaryDto[]> {
    try {
      return await firstValueFrom(this.inventoryApi.searchOptionGroupTemplates(search));
    } catch {
      return [];
    }
  }

  async getOptionGroupTemplate(templateId: string): Promise<OptionGroupTemplateDto | null> {
    this.templateActionErrorState.set(null);
    try {
      return await firstValueFrom(this.inventoryApi.getOptionGroupTemplate(templateId));
    } catch (error) {
      this.templateActionErrorState.set(this.toErrorMessage(error, 'Failed to load saved option group.'));
      return null;
    }
  }

  /** Creates an empty, product-independent template the admin can then populate via
   * `updateOptionGroupTemplate` — see `option-group-template-manager`'s "New" flow. */
  async createOptionGroupTemplate(request: CreateOptionGroupTemplateRequest): Promise<string | null> {
    this.templateActionErrorState.set(null);
    try {
      return await firstValueFrom(this.inventoryApi.createOptionGroupTemplate(request));
    } catch (error) {
      this.templateActionErrorState.set(this.toErrorMessage(error, 'Failed to create the new group.'));
      return null;
    }
  }

  async saveOptionGroupAsTemplate(groupId: string, request: SaveOptionGroupAsTemplateRequest): Promise<boolean> {
    this.templateActionErrorState.set(null);
    try {
      await firstValueFrom(this.inventoryApi.saveOptionGroupAsTemplate(groupId, request));
      return true;
    } catch (error) {
      this.templateActionErrorState.set(this.toErrorMessage(error, 'Failed to save as a reusable group.'));
      return false;
    }
  }

  async updateOptionGroupTemplate(templateId: string, request: UpdateOptionGroupTemplateRequest): Promise<boolean> {
    this.templateActionErrorState.set(null);
    try {
      await firstValueFrom(this.inventoryApi.updateOptionGroupTemplate(templateId, request));
      return true;
    } catch (error) {
      this.templateActionErrorState.set(this.toErrorMessage(error, 'Failed to update the saved option group.'));
      return false;
    }
  }

  async deleteOptionGroupTemplate(templateId: string): Promise<boolean> {
    this.templateActionErrorState.set(null);
    try {
      await firstValueFrom(this.inventoryApi.deleteOptionGroupTemplate(templateId));
      return true;
    } catch (error) {
      this.templateActionErrorState.set(this.toErrorMessage(error, 'Failed to delete the saved option group.'));
      return false;
    }
  }

  /** Imports a saved reusable group into the current product as independent option-group/option
   * records, then syncs variants once — a single round trip, not one create call per value.
   * `selectedOptionIds`, when given, imports only that subset of the template's options instead
   * of all of them — see `ProductOptionGroupsPanelComponent`'s selection-checklist step. */
  async importOptionGroupTemplate(
    templateId: string,
    resolution: ImportConflictResolution,
    selectedOptionIds?: readonly string[],
  ): Promise<boolean> {
    const productId = this.productId();
    if (!productId) {
      return false;
    }

    this.templateActionErrorState.set(null);
    try {
      const request: ImportOptionGroupTemplateRequest = { templateId, resolution, selectedOptionIds };
      await firstValueFrom(this.inventoryApi.importOptionGroupTemplate(productId, request));
      await this.syncVariants(productId);
      return true;
    } catch (error) {
      this.templateActionErrorState.set(this.toErrorMessage(error, 'Failed to import the saved option group.'));
      return false;
    }
  }

  openDescriptionTemplateManager(): void {
    this.descriptionTemplateManagerOpenState.set(true);
  }

  setDescriptionTemplateManagerOpen(open: boolean): void {
    this.descriptionTemplateManagerOpenState.set(open);
  }

  async searchOptionDescriptionTemplates(search: string): Promise<OptionDescriptionTemplateDto[]> {
    try {
      return await firstValueFrom(this.inventoryApi.searchOptionDescriptionTemplates(search));
    } catch {
      return [];
    }
  }

  async createOptionDescriptionTemplate(request: CreateOptionDescriptionTemplateRequest): Promise<boolean> {
    this.templateActionErrorState.set(null);
    try {
      await firstValueFrom(this.inventoryApi.createOptionDescriptionTemplate(request));
      return true;
    } catch (error) {
      this.templateActionErrorState.set(this.toErrorMessage(error, 'Failed to save the reusable description.'));
      return false;
    }
  }

  async updateOptionDescriptionTemplate(templateId: string, request: UpdateOptionDescriptionTemplateRequest): Promise<boolean> {
    this.templateActionErrorState.set(null);
    try {
      await firstValueFrom(this.inventoryApi.updateOptionDescriptionTemplate(templateId, request));
      return true;
    } catch (error) {
      this.templateActionErrorState.set(this.toErrorMessage(error, 'Failed to update the saved description.'));
      return false;
    }
  }

  async deleteOptionDescriptionTemplate(templateId: string): Promise<boolean> {
    this.templateActionErrorState.set(null);
    try {
      await firstValueFrom(this.inventoryApi.deleteOptionDescriptionTemplate(templateId));
      return true;
    } catch (error) {
      this.templateActionErrorState.set(this.toErrorMessage(error, 'Failed to delete the saved description.'));
      return false;
    }
  }

  async createVariant(request: CreateVariantRequest): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    try {

      const variantId = await firstValueFrom(this.inventoryApi.createVariant(productId, request));

      await this.reloadInventory(productId);

      await this.selectVariant(variantId);

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to create variant.'));

      return false;

    }

  }



  async bulkUpdateVariants(request: BulkUpdateVariantsRequest): Promise<number> {

    const productId = this.productId();

    if (!productId) {

      return 0;

    }



    try {

      const updated = await firstValueFrom(this.inventoryApi.bulkUpdateVariants(productId, request));

      await this.reloadInventory(productId);

      return updated;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to update variants.'));

      return 0;

    }

  }



  /**
   * Returns the full per-item result (not just a count) — every id is attempted independently
   * with the same protected-history/permission checks as a single delete, so a bulk request can
   * legitimately partially succeed and callers must be able to tell the admin which ones were
   * blocked, not just report a single deleted-count as if nothing else happened.
   */
  async bulkDeleteVariants(variantIds: readonly string[]): Promise<BulkVariantsResultDto | null> {
    const productId = this.productId();
    if (!productId || variantIds.length === 0) {
      return null;
    }

    try {
      const result = await firstValueFrom(this.inventoryApi.bulkDeleteVariants(productId, { variantIds }));
      await this.reloadInventory(productId);
      return result;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to delete variants.'));
      return null;
    }
  }

  async bulkDuplicateVariants(variantIds: readonly string[]): Promise<number> {
    const productId = this.productId();
    if (!productId || variantIds.length === 0) {
      return 0;
    }

    try {
      const result = await firstValueFrom(this.inventoryApi.bulkDuplicateVariants(productId, { variantIds }));
      await this.reloadInventory(productId);
      return result.successCount;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to duplicate variants.'));
      return 0;
    }
  }

  async exportVariantsCodes(variantIds: readonly string[], status?: string): Promise<Blob | null> {
    const productId = this.productId();
    if (!productId || variantIds.length === 0) {
      return null;
    }

    try {
      return await firstValueFrom(this.inventoryApi.exportVariantsCodes(productId, variantIds, status));
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to export codes.'));
      return null;
    }
  }

  async updateVariant(variantId: string, request: UpdateVariantRequest): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    try {

      await firstValueFrom(this.inventoryApi.updateVariant(variantId, request));

      await this.reloadInventory(productId);

      await this.selectVariant(variantId);

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to update variant.'));

      return false;

    }

  }



  /** Saves the note shoppers see on the product page for this variant, then refreshes the variant list. */
  async setVariantDescription(variantId: string, descriptionHtml: string | null, showInline: boolean): Promise<boolean> {
    const productId = this.productId();
    if (!productId) {
      return false;
    }

    try {
      await firstValueFrom(this.inventoryApi.setVariantDescription(variantId, { descriptionHtml, showDescriptionInline: showInline }));
      await this.reloadInventory(productId);
      await this.selectVariant(variantId);
      return true;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to save the variant instructions.'));
      return false;
    }
  }

  async setVariantFulfillmentMode(variantId: string, mode: FulfillmentMode): Promise<boolean> {
    const productId = this.productId();
    if (!productId) {
      return false;
    }

    try {
      await firstValueFrom(this.inventoryApi.setVariantFulfillmentMode(variantId, { fulfillmentMode: mode }));
      await this.reloadInventory(productId);
      await this.selectVariant(variantId);
      return true;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to update fulfillment mode.'));
      return false;
    }
  }

  async deleteVariant(variantId: string): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    try {

      await firstValueFrom(this.inventoryApi.deleteVariant(variantId));

      await this.reloadInventory(productId);

      const nextVariant = this.variantsState()[0];

      if (nextVariant) {

        await this.selectVariant(nextVariant.id);

      } else {

        this.selectedVariantIdState.set(null);

        this.batchesState.set([]);

        this.codesState.set([]);

      }

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to delete variant.'));

      return false;

    }

  }



  async duplicateVariant(variantId: string, skuSuffix?: string | null): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    try {

      const newVariantId = await firstValueFrom(

        this.inventoryApi.duplicateVariant(variantId, { skuSuffix: skuSuffix ?? null }),

      );

      await this.reloadInventory(productId);

      await this.selectVariant(newVariantId);

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to duplicate variant.'));

      return false;

    }

  }



  async activateVariant(variantId: string): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    try {

      await firstValueFrom(this.inventoryApi.activateVariant(variantId));

      await this.reloadInventory(productId);

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to activate variant.'));

      return false;

    }

  }



  async deactivateVariant(variantId: string): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    try {

      await firstValueFrom(this.inventoryApi.deactivateVariant(variantId));

      await this.reloadInventory(productId);

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to deactivate variant.'));

      return false;

    }

  }

  async archiveVariant(variantId: string): Promise<boolean> {
    const productId = this.productId();
    if (!productId) {
      return false;
    }

    try {
      await firstValueFrom(this.inventoryApi.archiveVariant(variantId));
      await this.reloadInventory(productId);
      return true;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to archive variant.'));
      return false;
    }
  }

  /** Always re-fetches fresh from the server — never assume a previous usage snapshot is still current. */
  async getVariantUsage(variantId: string): Promise<VariantUsageDto | null> {
    try {
      return await firstValueFrom(this.inventoryApi.getVariantUsage(variantId));
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to load variant usage.'));
      return null;
    }
  }

  async cleanupVariant(variantId: string): Promise<VariantUsageDto | null> {
    try {
      return await firstValueFrom(this.inventoryApi.cleanupVariant(variantId));
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to clean up variant.'));
      return null;
    }
  }



  async createBatch(request: CreateBatchRequest): Promise<boolean> {

    const variant = this.selectedVariant();

    const productId = this.productId();

    if (!variant || !productId) {

      return false;

    }



    try {

      const batchId = await firstValueFrom(this.inventoryApi.createBatch(variant.id, request));

      await this.reloadInventory(productId);

      await this.selectVariant(variant.id);

      this.selectedBatchIdState.set(batchId);

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to create batch.'));

      return false;

    }

  }



  /** Adds the chosen pictures as stock of the selected variant (one code per picture) into the selected batch. */
  async importPictures(files: readonly File[]): Promise<ImportCodesResultDto | null> {
    const variant = this.selectedVariant();
    const batch = this.selectedBatch();
    const productId = this.productId();
    if (!variant || !batch || !productId || files.length === 0) {
      return null;
    }

    try {
      const result = await firstValueFrom(this.inventoryApi.importImageCodes(variant.id, batch.id, files));
      await this.reloadInventory(productId);
      await this.selectVariant(variant.id);
      return result;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to upload the pictures.'));
      return null;
    }
  }

  /** The selected variant's unsold stock as a text file (what the quick dialog's "Download stock" gives). */
  async downloadStockText(): Promise<{ readonly blob: Blob; readonly codeCount: number; readonly pictureCount: number; readonly sku: string } | null> {
    const variant = this.selectedVariant();
    if (!variant) {
      return null;
    }
    try {
      return { ...(await this.inventoryApi.exportCodesText(variant.id)), sku: variant.sku };
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Could not download the stock.'));
      return null;
    }
  }

  /** The selected variant's unsold picture stock as a .zip. */
  async downloadStockPictures(): Promise<{ readonly blob: Blob; readonly pictureCount: number; readonly missingCount: number; readonly sku: string } | null> {
    const variant = this.selectedVariant();
    if (!variant) {
      return null;
    }
    try {
      return { ...(await this.inventoryApi.exportCodesPictures(variant.id)), sku: variant.sku };
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'There are no pictures in stock to download for this variant.'));
      return null;
    }
  }

  async importCodes(codes: readonly string[], batchId?: string, note?: string | null): Promise<ImportCodesResultDto | null> {

    const variant = this.selectedVariant();

    const batch = batchId

      ? this.batchesState().find((item) => item.id === batchId)

      : this.selectedBatch();

    const productId = this.productId();

    if (!variant || !batch || !productId || codes.length === 0) {

      return null;

    }



    try {

      const result = await firstValueFrom(this.inventoryApi.importCodes(variant.id, batch.id, { codes, note: note ?? null }));

      await this.reloadInventory(productId);

      await this.selectVariant(variant.id);

      return result;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to import codes.'));

      return null;

    }

  }



  async disableCode(codeId: string): Promise<boolean> {

    return this.runCodeAction(() => firstValueFrom(this.inventoryApi.disableCode(codeId)));

  }



  async markCodeFailed(codeId: string, reason: string): Promise<boolean> {

    return this.runCodeAction(() => firstValueFrom(this.inventoryApi.markCodeFailed(codeId, reason)));

  }



  async enableCode(codeId: string): Promise<boolean> {

    return this.runCodeAction(() => firstValueFrom(this.inventoryApi.enableCode(codeId)));

  }



  async deleteCode(codeId: string): Promise<boolean> {

    return this.runCodeAction(() => firstValueFrom(this.inventoryApi.deleteCode(codeId)));

  }



  /** Calls the dedicated reveal endpoint. Never caches the plaintext result. */
  async revealCode(codeId: string, reason: string): Promise<string | null> {
    try {
      const result = await firstValueFrom(this.inventoryApi.revealCode(codeId, reason));
      return result.digitalCode;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to reveal code.'));
      return null;
    }
  }



  async bulkDisableCodes(codeIds: readonly string[]): Promise<boolean> {

    const variant = this.selectedVariant();

    if (!variant || codeIds.length === 0) {

      return false;

    }



    try {

      await firstValueFrom(this.inventoryApi.bulkDisableCodes(variant.id, { codeIds }));

      await this.refreshSelectedVariantCodes();

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to disable codes.'));

      return false;

    }

  }



  async bulkDeleteCodes(codeIds: readonly string[]): Promise<boolean> {

    const variant = this.selectedVariant();

    if (!variant || codeIds.length === 0) {

      return false;

    }



    try {

      await firstValueFrom(this.inventoryApi.bulkDeleteCodes(variant.id, { codeIds }));

      await this.refreshSelectedVariantCodes();

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to delete codes.'));

      return false;

    }

  }



  async exportCodes(status?: string): Promise<Blob | null> {

    const variant = this.selectedVariant();

    if (!variant) {

      return null;

    }



    try {

      return await firstValueFrom(this.inventoryApi.exportCodes(variant.id, status));

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to export codes.'));

      return null;

    }

  }



  /** Returns the new supplier's id (with the list already refreshed), or null when it could not be saved. */
  async createSupplier(request: CreateSupplierRequest): Promise<string | null> {
    try {
      const id = await firstValueFrom(this.inventoryApi.createSupplier(request));
      this.suppliersLoaded = false;
      await this.loadSuppliers();
      return id;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to create supplier.'));
      return null;
    }
  }



  private async runProductAction(action: () => Promise<void>, fallback: string): Promise<boolean> {

    const productId = this.productId();

    if (!productId) {

      return false;

    }



    this.submittingState.set(true);

    this.submitErrorState.set(null);



    try {

      await action();

      const product = await firstValueFrom(this.productApi.getProductById(productId));

      this.productState.set({ ...product, images: this.imagesState() });

      return true;

    } catch (error) {

      this.submitErrorState.set(this.toErrorMessage(error, fallback));

      return false;

    } finally {

      this.submittingState.set(false);

    }

  }



  private async runCodeAction(action: () => Promise<void>): Promise<boolean> {

    try {

      await action();

      await this.refreshSelectedVariantCodes();

      return true;

    } catch (error) {

      this.errorState.set(this.toErrorMessage(error, 'Failed to update code.'));

      return false;

    }

  }



  private async refreshSelectedVariantCodes(): Promise<void> {

    const variantId = this.selectedVariantIdState();

    const productId = this.productId();

    if (!variantId || !productId) {

      return;

    }



    await this.selectVariant(variantId, {

      pageNumber: this.codesPageState(),

      pageSize: this.codesPageSizeState(),

    });

    await this.reloadInventory(productId);

  }



  /**
   * Changing option groups or values no longer creates variants by itself: a product only gets the variants the admin
   * chooses to create (see `createSelectedVariants`), so half-built or unwanted combinations never appear on their own.
   * This just refreshes what is shown.
   */
  private async syncVariants(productId: string): Promise<void> {
    this.variantSyncErrorState.set(null);
    await this.reloadInventory(productId);
  }

  /** Creates variants for exactly the chosen combinations (each an array of option ids), then refreshes the list. */
  async createSelectedVariants(combinations: readonly (readonly string[])[]): Promise<boolean> {
    const productId = this.productId();
    if (!productId || combinations.length === 0) {
      return false;
    }

    try {
      const result = await firstValueFrom(this.inventoryApi.generateVariants(productId, combinations));
      this.variantGenerationState.set(result);
      this.variantSyncErrorState.set(null);
      await this.reloadInventory(productId);
      return true;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Could not create the variants.'));
      return false;
    }
  }

  /** Shows the variants as they are now, after something else changed them. */
  async refreshVariants(): Promise<void> {
    const productId = this.productId();
    if (productId) {
      await this.reloadInventory(productId);
    }
  }

  private async reloadInventory(productId: string): Promise<void> {

    const [variants, optionGroups, statistics] = await Promise.all([

      firstValueFrom(this.inventoryApi.getProductVariants(productId)),

      firstValueFrom(this.inventoryApi.getOptionGroups(productId)),

      firstValueFrom(this.inventoryApi.getStatistics(productId)),

    ]);

    this.variantsState.set(variants);

    this.optionGroupsState.set(optionGroups);

    this.statisticsState.set(statistics);

  }



  async loadCategories(): Promise<void> {

    this.categoriesLoadingState.set(true);



    try {

      const result = await firstValueFrom(

        this.categoryApi.getCategories({

          pageNumber: 1,

          pageSize: CATEGORY_PAGE_SIZE,

          activeOnly: true,

        }),

      );



      this.categoriesState.set(

        (result.items ?? []).map((category) => ({

          id: category.id,

          label: category.nameEn,

          parentId: category.parentId,

        })),

      );

    } catch {

      this.categoriesState.set([]);

    } finally {

      this.categoriesLoadingState.set(false);

    }

  }

  async loadCollections(): Promise<void> {
    this.collectionsLoadingState.set(true);

    try {
      const result = await firstValueFrom(
        this.collectionApi.getCollections({ pageNumber: 1, pageSize: COLLECTION_PAGE_SIZE }),
      );

      this.collectionsState.set(
        (result.items ?? []).map((collection) => ({
          id: collection.id,
          label: collection.name,
          parentId: collection.parentId,
        })),
      );
    } catch {
      this.collectionsState.set([]);
    } finally {
      this.collectionsLoadingState.set(false);
    }
  }



  private toErrorMessage(error: unknown, fallback: string): string {

    if (error instanceof ApiError) {

      return error.message;

    }



    return fallback;

  }

}


