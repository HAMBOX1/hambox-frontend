import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';

import { ApiClientService } from '../../../core/api/api-client.service';
import { SUPPLIERS_API } from '../../../core/api/api-endpoints';
import { ApiError } from '../../../core/models/api-error.model';
import { ProductSupplierMappingStatusDto } from '../../admin/suppliers/models/supplier.model';
import { CategoryOption } from '../models/category.model';
import { CollectionOption } from '../models/collection.model';
import {
  BulkProductsResult,
  CreateProductRequest,
  MergeProductsResult,
  BulkFulfillmentMode,
  PriceAdjustmentMode,
  Product,
  ProductBulkSelection,
  ProductSortBy,
  ProductStatus,
  ProductStatusCounts,
  UpdateProductRequest,
} from '../models/product.model';
import { toUpdateProductRequest } from '../utils/product-display.utils';
import { CatalogExportScope } from '../import-export/models/import-export.model';
import { CategoryApiService } from './category-api.service';
import { CollectionApiService } from './collection-api.service';
import { ProductApiService } from './product-api.service';

/** The server's own limit for "everything matching". */
const EXPORT_MAX_PRODUCTS = 10000;
const DEFAULT_PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Root-scoped (not provided by `ProductCatalogPageComponent` itself) so the list's tab/page/
 * size/sort/search/filters survive navigating to a product's Edit page and back — the page
 * component is destroyed and recreated by the router on that round trip, and a component-scoped
 * facade would reset to defaults every time. The tradeoff: this state also outlives navigating to
 * an unrelated admin section and back, which reads as "remembered filters", not "reset" — doesn't
 * fully reset until the SPA itself reloads.
 */
@Injectable({ providedIn: 'root' })
export class ProductCatalogFacade {
  private readonly api = inject(ProductApiService);
  private readonly categoryApi = inject(CategoryApiService);
  private readonly collectionApi = inject(CollectionApiService);
  private readonly apiClient = inject(ApiClientService);

  private readonly itemsState = signal<readonly Product[]>([]);
  private readonly loadingState = signal(false);
  private readonly searchTermState = signal('');
  private readonly statusFilterState = signal('');
  private readonly sortByState = signal<ProductSortBy | null>(null);
  private readonly errorState = signal<string | null>(null);
  private readonly totalCountState = signal(0);
  private readonly pageNumberState = signal(1);
  private readonly pageSizeState = signal(DEFAULT_PAGE_SIZE);
  private readonly selectedProductIdState = signal<string | null>(null);
  private readonly updatingStatusState = signal(false);
  private readonly actionLoadingState = signal(false);
  private readonly statusErrorState = signal<string | null>(null);
  private readonly categoryOptionsState = signal<readonly CategoryOption[]>([]);
  private categoryOptionsLoaded = false;
  private readonly collectionOptionsState = signal<readonly CollectionOption[]>([]);
  private collectionOptionsLoaded = false;
  private readonly collectionFilterState = signal<string | null>(null);
  private readonly categoryFilterState = signal<string | null>(null);
  private readonly supplierMappingFilterState = signal('');
  private readonly supplierMappingFilterProductIdsState = signal<readonly string[] | null>(null);
  private readonly mappingStatusByProductIdState = signal<ReadonlyMap<string, ProductSupplierMappingStatusDto>>(new Map());

  // Bulk multi-select — a Set for O(1) toggle/lookup regardless of catalog size (see the variant
  // manager's array+`.includes()` pattern for the O(n²) shape this avoids). Never cleared by
  // setPage/setSort/setSearchTerm/setStatusFilter — only by an explicit clear or a successful
  // bulk action — so it survives sorting/filtering/searching/pagination as required.
  private readonly bulkSelectedIdsState = signal<ReadonlySet<string>>(new Set());
  private readonly selectAllMatchingState = signal(false);
  private readonly bulkActionLoadingState = signal(false);
  private readonly bulkErrorState = signal<string | null>(null);
  private readonly statusCountsState = signal<ProductStatusCounts | null>(null);
  private readonly pendingMergeOnlyState = signal(false);
  private readonly favoritesOnlyState = signal(false);

  private searchDebounceTimer: ReturnType<typeof setTimeout> | undefined;
  private hasLoaded = false;

  readonly items = this.itemsState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly searchTerm = this.searchTermState.asReadonly();
  readonly statusFilter = this.statusFilterState.asReadonly();
  readonly sortBy = this.sortByState.asReadonly();
  readonly categoryOptions = this.categoryOptionsState.asReadonly();
  readonly collectionOptions = this.collectionOptionsState.asReadonly();
  readonly collectionFilter = this.collectionFilterState.asReadonly();
  /** Main (public) category filter, separate from the internal-category (collection) filter. */
  readonly categoryFilter = this.categoryFilterState.asReadonly();
  readonly supplierMappingFilter = this.supplierMappingFilterState.asReadonly();
  readonly mappingStatusByProductId = this.mappingStatusByProductIdState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly totalCount = this.totalCountState.asReadonly();
  readonly pageNumber = this.pageNumberState.asReadonly();
  readonly pageSize = this.pageSizeState.asReadonly();
  readonly selectedProductId = this.selectedProductIdState.asReadonly();
  readonly updatingStatus = this.updatingStatusState.asReadonly();
  readonly actionLoading = this.actionLoadingState.asReadonly();
  readonly statusError = this.statusErrorState.asReadonly();

  readonly hasActiveSearch = computed(() => this.searchTermState().trim().length > 0);
  readonly hasActiveFilters = computed(
    () =>
      this.hasActiveSearch() ||
      this.statusFilterState().trim().length > 0 ||
      this.collectionFilterState() !== null ||
      this.categoryFilterState() !== null ||
      this.pendingMergeOnlyState() ||
      this.favoritesOnlyState(),
  );
  readonly isEmpty = computed(() => !this.loading() && this.items().length === 0);

  readonly selectedProduct = computed(() => {
    const selectedId = this.selectedProductIdState();

    if (!selectedId) {
      return null;
    }

    return this.itemsState().find((product) => product.id === selectedId) ?? null;
  });

  readonly bulkSelectedIds = this.bulkSelectedIdsState.asReadonly();
  readonly selectAllMatchingActive = this.selectAllMatchingState.asReadonly();
  readonly bulkActionLoading = this.bulkActionLoadingState.asReadonly();
  readonly bulkError = this.bulkErrorState.asReadonly();
  readonly statusCounts = this.statusCountsState.asReadonly();
  readonly pendingMergeOnly = this.pendingMergeOnlyState.asReadonly();
  readonly favoritesOnly = this.favoritesOnlyState.asReadonly();

  readonly bulkSelectedCount = computed(() =>
    this.selectAllMatchingState() ? this.totalCountState() : this.bulkSelectedIdsState().size,
  );

  readonly isAllPageSelected = computed(() => {
    const items = this.itemsState();
    if (items.length === 0) {
      return false;
    }

    const ids = this.bulkSelectedIdsState();
    return this.selectAllMatchingState() || items.every((product) => ids.has(product.id));
  });

  /** "Select all matching" is worked out on the server from search, status, category and internal category (see
   * `BulkProductSelectionResolver`). Under any other filter it would silently reach products that are not on screen. */
  private readonly canSelectAllMatching = computed(
    () =>
      !this.pendingMergeOnlyState() &&
      !this.favoritesOnlyState() &&
      this.supplierMappingFilterProductIdsState() === null,
  );

  /** Show the "select all N matching your filter" prompt only once the whole loaded page is
   * checked and there's more beyond it. */
  readonly canOfferSelectAllMatching = computed(
    () =>
      this.isAllPageSelected() &&
      !this.selectAllMatchingState() &&
      this.canSelectAllMatching() &&
      this.totalCountState() > this.itemsState().length,
  );

  setSearchTerm(term: string): void {
    this.dropAllMatchingSelection();
    this.searchTermState.set(term);
    this.pageNumberState.set(1);
    this.scheduleReload();
  }

  setStatusFilter(status: string): void {
    this.dropAllMatchingSelection();
    this.statusFilterState.set(status);
    this.pendingMergeOnlyState.set(false);
    this.favoritesOnlyState.set(false);
    this.pageNumberState.set(1);
    void this.fetchProducts();
  }

  /** Toggles the "Pending Merge" tab — mutually exclusive with the regular status tabs, since a
   * parked duplicate keeps whatever status it had (see `Product.SetPendingMerge`) and is otherwise
   * excluded from every status-scoped view server-side (see `ProductQueryFilters.ApplyBaseFilters`). */
  setPendingMergeOnly(value: boolean): void {
    this.dropAllMatchingSelection();
    this.pendingMergeOnlyState.set(value);
    if (value) {
      this.statusFilterState.set('');
      this.favoritesOnlyState.set(false);
    }
    this.pageNumberState.set(1);
    void this.fetchProducts();
  }

  /** Toggles the "Favorites" tab — mutually exclusive with the regular status tabs and Pending
   * Merge, same reasoning as `setPendingMergeOnly`: a favorited product keeps whatever status it
   * had, this just narrows which ones show. */
  setFavoritesOnly(value: boolean): void {
    this.dropAllMatchingSelection();
    this.favoritesOnlyState.set(value);
    if (value) {
      this.statusFilterState.set('');
      this.pendingMergeOnlyState.set(false);
    }
    this.pageNumberState.set(1);
    void this.fetchProducts();
  }

  /** Also settable directly from a Collections-page "View products" navigation
   * (see `CollectionListPageComponent.viewProducts`), which lands here via a query param. */
  setCollectionFilter(collectionId: string | null): void {
    this.dropAllMatchingSelection();
    this.collectionFilterState.set(collectionId);
    this.pageNumberState.set(1);
    void this.fetchProducts();
  }

  setCategoryFilter(categoryId: string | null): void {
    this.dropAllMatchingSelection();
    this.categoryFilterState.set(categoryId);
    this.pageNumberState.set(1);
    void this.fetchProducts();
  }

  clearFilters(): void {
    this.showOnly({});
  }

  /** The products of one category or internal category, whatever the list was filtered by before. */
  showOnly(filter: { readonly categoryId?: string | null; readonly collectionId?: string | null }): void {
    this.dropAllMatchingSelection();
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }

    this.searchTermState.set('');
    this.statusFilterState.set('');
    this.pendingMergeOnlyState.set(false);
    this.favoritesOnlyState.set(false);
    this.collectionFilterState.set(filter.collectionId ?? null);
    this.categoryFilterState.set(filter.categoryId ?? null);
    this.supplierMappingFilterState.set('');
    this.supplierMappingFilterProductIdsState.set(null);
    this.pageNumberState.set(1);
    void this.fetchProducts();
  }

  /**
   * Resolves the matching product-id set from the Suppliers module first (status is a computed,
   * cross-supplier value — never a Catalog column), then narrows the existing paged product query to
   * exactly that id set so pagination stays correct. `status` is `'all' | FullyMapped | PartiallyMapped
   * | Unmapped | SupplierUnavailable | MappingError`.
   */
  async setSupplierMappingFilter(status: string): Promise<void> {
    this.dropAllMatchingSelection();
    this.supplierMappingFilterState.set(status);
    this.pageNumberState.set(1);

    if (!status || status === 'all') {
      this.supplierMappingFilterProductIdsState.set(null);
      void this.fetchProducts();
      return;
    }

    this.loadingState.set(true);
    try {
      const statusByProductId = await firstValueFrom(
        this.apiClient.post<Readonly<Record<string, ProductSupplierMappingStatusDto>>>(
          SUPPLIERS_API.productMappingStatus,
          { productIds: null },
        ),
      );
      const matchingIds = Object.entries(statusByProductId)
        .filter(([, value]) => value.status === status)
        .map(([productId]) => productId);
      this.supplierMappingFilterProductIdsState.set(matchingIds);
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to filter by supplier mapping status.'));
      this.supplierMappingFilterProductIdsState.set([]);
    }

    void this.fetchProducts();
  }

  setSort(sortBy: ProductSortBy | null): void {
    if (this.sortByState() === sortBy) {
      return;
    }

    this.sortByState.set(sortBy);
    this.pageNumberState.set(1);
    void this.fetchProducts();
  }

  async loadCategoryOptions(): Promise<void> {
    if (this.categoryOptionsLoaded) {
      return;
    }

    this.categoryOptionsLoaded = true;
    await this.fetchCategoryOptions();
  }

  /** Force-refetches categories — used after creating one inline (e.g. from the category popover). */
  async refreshCategoryOptions(): Promise<void> {
    this.categoryOptionsLoaded = true;
    await this.fetchCategoryOptions();
  }

  private async fetchCategoryOptions(): Promise<void> {
    try {
      const result = await firstValueFrom(
        this.categoryApi.getCategories({ pageNumber: 1, pageSize: 100, activeOnly: true }),
      );
      this.categoryOptionsState.set(
        (result.items ?? []).map((category) => ({
          id: category.id,
          label: category.nameEn,
          parentId: category.parentId,
        })),
      );
    } catch {
      this.categoryOptionsLoaded = false;
    }
  }

  async loadCollectionOptions(): Promise<void> {
    if (this.collectionOptionsLoaded) {
      return;
    }

    this.collectionOptionsLoaded = true;
    await this.fetchCollectionOptions();
  }

  /** Force-refetches collections — used after creating one inline (e.g. from the collections popover). */
  async refreshCollectionOptions(): Promise<void> {
    this.collectionOptionsLoaded = true;
    await this.fetchCollectionOptions();
  }

  private async fetchCollectionOptions(): Promise<void> {
    try {
      const result = await firstValueFrom(
        this.collectionApi.getCollections({ pageNumber: 1, pageSize: 200 }),
      );
      this.collectionOptionsState.set(
        (result.items ?? []).map((collection) => ({
          id: collection.id,
          label: collection.name,
          parentId: collection.parentId,
        })),
      );
    } catch {
      this.collectionOptionsLoaded = false;
    }
  }

  async updateProductInline(
    product: Product,
    patch: Partial<
      Pick<UpdateProductRequest, 'nameEn' | 'categoryId' | 'additionalCategoryIds' | 'collectionIds' | 'price'>
    >,
  ): Promise<boolean> {
    this.actionLoadingState.set(true);
    this.errorState.set(null);

    try {
      const request = { ...toUpdateProductRequest(product, product.status), ...patch };
      await firstValueFrom(this.api.updateProduct(product.id, request));
      await this.fetchProducts(true);
      return true;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to update product.'));
      return false;
    } finally {
      this.actionLoadingState.set(false);
    }
  }

  setPage(pageNumber: number, pageSize: number): void {
    if (this.pageNumberState() === pageNumber && this.pageSizeState() === pageSize && this.hasLoaded) {
      return;
    }

    this.pageNumberState.set(pageNumber);
    this.pageSizeState.set(pageSize);
    void this.fetchProducts();
  }

  selectProduct(productId: string): void {
    this.selectedProductIdState.set(productId);
    this.statusErrorState.set(null);
  }

  clearSelection(): void {
    this.selectedProductIdState.set(null);
    this.statusErrorState.set(null);
  }

  async updateProductStatus(product: Product, status: ProductStatus): Promise<boolean> {
    if (product.status === status) {
      return true;
    }

    this.updatingStatusState.set(true);
    this.statusErrorState.set(null);

    try {
      if (status === 'Active') {
        await firstValueFrom(this.api.publishProduct(product.id));
      } else if (status === 'Inactive') {
        await firstValueFrom(this.api.deactivateProduct(product.id));
      } else if (status === 'Archived') {
        await firstValueFrom(this.api.archiveProduct(product.id));
      } else {
        await firstValueFrom(
          this.api.updateProduct(product.id, toUpdateProductRequest(product, status)),
        );
      }

      await this.fetchProducts(true);
      return true;
    } catch (error) {
      this.statusErrorState.set(this.toErrorMessage(error, 'Failed to update product status.'));
      return false;
    } finally {
      this.updatingStatusState.set(false);
    }
  }

  async deleteProduct(productId: string): Promise<boolean> {
    this.actionLoadingState.set(true);
    this.errorState.set(null);

    try {
      await firstValueFrom(this.api.deleteProduct(productId));
      if (this.selectedProductIdState() === productId) {
        this.selectedProductIdState.set(null);
      }
      await this.fetchProducts(true);
      return true;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to delete product.'));
      return false;
    } finally {
      this.actionLoadingState.set(false);
    }
  }

  async duplicateProduct(productId: string, nameSuffix?: string | null): Promise<string | null> {
    this.actionLoadingState.set(true);
    this.errorState.set(null);

    try {
      const newId = await firstValueFrom(this.api.duplicateProduct(productId, nameSuffix));
      await this.fetchProducts(true);
      return newId;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to duplicate product.'));
      return null;
    } finally {
      this.actionLoadingState.set(false);
    }
  }

  async publishProduct(productId: string): Promise<boolean> {
    return this.runProductAction(productId, () => firstValueFrom(this.api.publishProduct(productId)));
  }

  async archiveProduct(productId: string): Promise<boolean> {
    return this.runProductAction(productId, () => firstValueFrom(this.api.archiveProduct(productId)));
  }

  async restoreProduct(productId: string): Promise<boolean> {
    return this.runProductAction(productId, () => firstValueFrom(this.api.restoreProduct(productId)));
  }

  async setChatDelivery(productId: string, capacity: number, instant = false, variantId: string | null = null): Promise<boolean> {
    return this.runProductAction(productId, () =>
      firstValueFrom(this.api.quickSetChatDelivery(productId, capacity, instant, variantId)),
    );
  }

  reload(): Promise<void> {
    return this.fetchProducts(true);
  }

  toggleBulkSelect(productId: string): void {
    this.selectAllMatchingState.set(false);
    this.bulkSelectedIdsState.update((current) => {
      const next = new Set(current);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  }

  /** Applies a shift-click range (or any explicit id list) as the selection, replacing individual toggles. */
  setBulkSelection(productIds: readonly string[]): void {
    this.selectAllMatchingState.set(false);
    this.bulkSelectedIdsState.set(new Set(productIds));
  }

  selectAllOnPage(): void {
    this.selectAllMatchingState.set(false);
    this.bulkSelectedIdsState.set(new Set(this.itemsState().map((product) => product.id)));
  }

  /** Falls back to the loaded page under a filter the server can't repeat. */
  selectAllMatchingFilter(): void {
    if (!this.canSelectAllMatching()) {
      this.selectAllOnPage();
      return;
    }

    this.selectAllMatchingState.set(true);
  }

  /** "All matching" meant the old filter; keeping it would move the selection to products nobody picked. */
  private dropAllMatchingSelection(): void {
    this.selectAllMatchingState.set(false);
  }

  clearBulkSelection(): void {
    this.selectAllMatchingState.set(false);
    this.bulkSelectedIdsState.set(new Set());
    this.bulkErrorState.set(null);
  }

  /** What is ticked, by id or as "everything matching". */
  currentBulkSelection(): ProductBulkSelection {
    if (this.selectAllMatchingState()) {
      return this.everythingMatching();
    }

    return { productIds: [...this.bulkSelectedIdsState()], selectAllMatching: false };
  }

  private everythingMatching() {
    const status = this.statusFilterState().trim();
    return {
      selectAllMatching: true,
      searchTerm: this.searchTermState().trim() || undefined,
      status: status ? (status as ProductStatus) : undefined,
      categoryId: this.categoryFilterState() ?? undefined,
      collectionId: this.collectionFilterState() ?? undefined,
    };
  }

  /**
   * What an export from this page covers: the ticked products, else everything the filters match (on every page), else the whole
   * catalog. Filters the server cannot repeat are sent as the products themselves, so the export is never wider than the list.
   */
  async exportScope(): Promise<CatalogExportScope> {
    if (!this.selectAllMatchingState() && this.bulkSelectedIdsState().size > 0) {
      return { productIds: [...this.bulkSelectedIdsState()], selectAllMatching: false, exportEntireCatalog: false };
    }

    if (!this.canSelectAllMatching()) {
      const productIds = await this.matchingProductIds(EXPORT_MAX_PRODUCTS + 1);
      if (productIds.length > EXPORT_MAX_PRODUCTS) {
        throw new Error('Too many products to export under this filter.');
      }
      return { productIds, selectAllMatching: false, exportEntireCatalog: false };
    }

    return this.selectAllMatchingState() || this.hasActiveFilters()
      ? { ...this.everythingMatching(), exportEntireCatalog: false }
      : { selectAllMatching: false, exportEntireCatalog: true };
  }

  async bulkPublish(): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() => this.api.bulkProducts(this.currentBulkSelection(), 'publish'));
  }

  async bulkUnpublish(): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() => this.api.bulkProducts(this.currentBulkSelection(), 'unpublish'));
  }

  async bulkArchive(): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() => this.api.bulkProducts(this.currentBulkSelection(), 'archive'));
  }

  async bulkChangeCategory(targetCategoryId: string): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() =>
      this.api.bulkProducts(this.currentBulkSelection(), 'change-category', { targetCategoryId }),
    );
  }

  async bulkAdjustPrice(priceMode: PriceAdjustmentMode, priceValue: number): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() =>
      this.api.bulkProducts(this.currentBulkSelection(), 'adjust-price', { priceMode, priceValue }),
    );
  }

  /** Adds / removes one product to one internal category through the light assign/remove endpoint. */
  async setProductCollection(productId: string, collectionId: string, assigned: boolean): Promise<boolean> {
    return this.runProductAction(productId, async () => {
      await firstValueFrom(
        this.api.bulkProducts(
          { productIds: [productId], selectAllMatching: false },
          assigned ? 'assign-collection' : 'remove-collection',
          { targetCollectionId: collectionId },
        ),
      );
    });
  }

  /** Switches every variant of one product to Manual or Supplier delivery (the stock cell's delivery menu). */
  async setProductFulfillment(productId: string, mode: BulkFulfillmentMode): Promise<boolean> {
    return this.runProductAction(productId, async () => {
      await firstValueFrom(
        this.api.bulkProducts({ productIds: [productId], selectAllMatching: false }, 'set-fulfillment', {
          targetFulfillmentMode: mode,
        }),
      );
    });
  }

  /** Sets how every variant of the selected products is delivered (On-Delivery / Manual / Supplier). */
  async bulkSetFulfillment(targetFulfillmentMode: BulkFulfillmentMode): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() =>
      this.api.bulkProducts(this.currentBulkSelection(), 'set-fulfillment', { targetFulfillmentMode }),
    );
  }

  /** Sets (or, with both texts empty, clears) the storefront badge of the selected products. */
  async bulkSetBadge(badgeTextEn: string, badgeTextAr: string, badgeColor: string | null = null): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() =>
      this.api.bulkProducts(this.currentBulkSelection(), 'set-badge', { badgeTextEn, badgeTextAr, badgeColor }),
    );
  }

  /** Same for a single product (the row menu), without touching the bulk selection. */
  async setProductBadge(productId: string, badgeTextEn: string, badgeTextAr: string, badgeColor: string | null = null): Promise<boolean> {
    return this.runProductAction(productId, async () => {
      await firstValueFrom(
        this.api.bulkProducts({ productIds: [productId], selectAllMatching: false }, 'set-badge', { badgeTextEn, badgeTextAr, badgeColor }),
      );
    });
  }

  /** Sets the sale price of the selected products so that `(sale − cost) / sale` equals `marginPercent`. */
  async bulkSetMargin(marginPercent: number): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() =>
      this.api.bulkProducts(this.currentBulkSelection(), 'set-margin', { priceValue: marginPercent }),
    );
  }

  /**
   * Gives every variant of the selected products an old price so customers see it struck through with this discount
   * (20 = "-20%"); 0 removes the old price. The sale price itself is not touched.
   */
  async bulkSetOldPrice(discountPercent: number): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() =>
      this.api.bulkProducts(this.currentBulkSelection(), 'set-old-price', { priceValue: discountPercent }),
    );
  }

  /** Writes the same purchase caps / manual-review / Elite-exemption settings to every selected product. */
  async bulkSetPurchaseControls(controls: {
    maxQuantityPerOrder: number | null;
    maxQuantityPerUserPerDay: number | null;
    requiresManualReview: boolean;
    exemptMembers: boolean;
  }): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() => this.api.bulkProducts(this.currentBulkSelection(), 'set-purchase-controls', controls));
  }

  async bulkAssignCollection(targetCollectionId: string): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() =>
      this.api.bulkProducts(this.currentBulkSelection(), 'assign-collection', { targetCollectionId }),
    );
  }

  async bulkRemoveCollection(targetCollectionId: string): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() =>
      this.api.bulkProducts(this.currentBulkSelection(), 'remove-collection', { targetCollectionId }),
    );
  }

  /** "Create Collection From Selection" — a frontend-only orchestration (no dedicated backend
   * endpoint): create the collection, then bulk-assign the current selection to it. */
  async createCollectionFromSelectionAndAssign(name: string): Promise<BulkProductsResult | null> {
    try {
      const collectionId = await firstValueFrom(this.collectionApi.createCollection({ name }));
      await this.refreshCollectionOptions();
      return await this.bulkAssignCollection(collectionId);
    } catch (error) {
      this.bulkErrorState.set(this.toErrorMessage(error, 'Failed to create internal category.'));
      return null;
    }
  }

  async bulkDelete(): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() => this.api.bulkDeleteProducts(this.currentBulkSelection()));
  }

  async bulkDuplicate(nameSuffix?: string | null): Promise<BulkProductsResult | null> {
    return this.runBulkAction(() => this.api.bulkDuplicateProducts(this.currentBulkSelection(), nameSuffix));
  }

  /**
   * Merges `sourceProductIds` into `targetProductId` (each source becomes a variant of the target,
   * keeping its own price, and is removed from the catalog). Unlike the other bulk actions this never
   * runs against "select all matching filter" — the caller must pass an explicit, visually-confirmed
   * id list — so it doesn't go through `currentBulkSelection()`/`runBulkAction()`. On a stock-loss
   * conflict (some source has raw stock that can't be carried over into the variant model) this
   * returns `requiresStockLossConfirmation: true` instead of setting `bulkError`, so the merge dialog
   * can re-prompt with the confirmation checkbox rather than showing a dead-end error toast.
   */
  async mergeProducts(
    targetProductId: string,
    sourceProductIds: readonly string[],
    confirmStockLoss: boolean,
    variantLabels?: Readonly<Record<string, string>>,
  ): Promise<{ result: MergeProductsResult | null; requiresStockLossConfirmation: boolean }> {
    this.bulkActionLoadingState.set(true);
    this.bulkErrorState.set(null);

    try {
      const result = await firstValueFrom(
        this.api.mergeProducts({
          targetProductId,
          sourceProductIds: [...sourceProductIds],
          confirmStockLoss,
          variantLabels,
        }),
      );
      this.clearBulkSelection();
      await this.fetchProducts(true);
      return { result, requiresStockLossConfirmation: false };
    } catch (error) {
      if (error instanceof ApiError && error.code === 'Products.MergeStockLossRequiresConfirmation') {
        return { result: null, requiresStockLossConfirmation: true };
      }

      this.bulkErrorState.set(this.toErrorMessage(error, 'Failed to merge products.'));
      return { result: null, requiresStockLossConfirmation: false };
    } finally {
      this.bulkActionLoadingState.set(false);
    }
  }

  /** Creates a brand-new product, for the merge dialog's "create a new product" target option —
   * the caller then merges/parks the selected sources into the returned id exactly as it would an
   * existing product. Reuses the same `ProductApiService.createProduct` the product-edit page uses. */
  async createProduct(request: CreateProductRequest): Promise<string | null> {
    this.bulkActionLoadingState.set(true);
    this.bulkErrorState.set(null);

    try {
      return await firstValueFrom(this.api.createProduct(request));
    } catch (error) {
      this.bulkErrorState.set(this.toErrorMessage(error, 'Failed to create product.'));
      return null;
    } finally {
      this.bulkActionLoadingState.set(false);
    }
  }

  /**
   * Parks each of `sourceProductIds` as a pending merge into `targetProductId` — the deferred
   * alternative to `mergeProducts`: nothing is touched yet (no variant, no stock loss), so unlike
   * `mergeProducts` this never needs a stock-loss confirmation round trip. Mirrors `mergeProducts`'s
   * loading/error/refetch shape so the merge dialog can treat both paths the same way.
   */
  async setPendingMergeForSelection(
    targetProductId: string,
    sourceProductIds: readonly string[],
  ): Promise<boolean> {
    this.bulkActionLoadingState.set(true);
    this.bulkErrorState.set(null);

    try {
      await Promise.all(
        sourceProductIds.map((sourceProductId) =>
          firstValueFrom(this.api.setPendingMerge(sourceProductId, targetProductId)),
        ),
      );
      this.clearBulkSelection();
      await this.fetchProducts(true);
      return true;
    } catch (error) {
      this.bulkErrorState.set(this.toErrorMessage(error, 'Failed to mark products as pending merge.'));
      return false;
    } finally {
      this.bulkActionLoadingState.set(false);
    }
  }

  /** Unlinks a previously parked duplicate — it reappears in the normal catalog list at whatever
   * status it had. Used by the "Unlink" row action in the Pending Merge tab. */
  async clearPendingMerge(productId: string): Promise<boolean> {
    this.actionLoadingState.set(true);
    this.errorState.set(null);

    try {
      await firstValueFrom(this.api.clearPendingMerge(productId));
      await this.fetchProducts(true);
      return true;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Failed to unlink pending merge.'));
      return false;
    } finally {
      this.actionLoadingState.set(false);
    }
  }

  /** Optimistically flips the star locally so the click feels instant, then persists it — reverts
   * on failure. If the Favorites tab is active, a successful unstar also refetches so the product
   * drops out of the now-stale list immediately instead of lingering until the next reload. */
  async toggleFavorite(productId: string, isFavorite: boolean): Promise<boolean> {
    this.itemsState.update((items) =>
      items.map((product) => (product.id === productId ? { ...product, isFavorite } : product)),
    );

    try {
      await firstValueFrom(this.api.setFavorite(productId, isFavorite));
      if (this.favoritesOnlyState()) {
        await this.fetchProducts(true);
      }
      return true;
    } catch (error) {
      this.itemsState.update((items) =>
        items.map((product) => (product.id === productId ? { ...product, isFavorite: !isFavorite } : product)),
      );
      this.errorState.set(this.toErrorMessage(error, 'Failed to update favorite.'));
      return false;
    }
  }

  async exportSelected(): Promise<Blob | null> {
    this.bulkActionLoadingState.set(true);
    this.bulkErrorState.set(null);

    try {
      return await firstValueFrom(this.api.exportProducts(this.currentBulkSelection()));
    } catch (error) {
      this.bulkErrorState.set(this.toErrorMessage(error, 'Failed to export products.'));
      return null;
    } finally {
      this.bulkActionLoadingState.set(false);
    }
  }

  private async runBulkAction(
    action: () => Observable<BulkProductsResult>,
  ): Promise<BulkProductsResult | null> {
    this.bulkActionLoadingState.set(true);
    this.bulkErrorState.set(null);

    try {
      const result = await firstValueFrom(action());
      this.clearBulkSelection();
      await this.fetchProducts(true);
      return result;
    } catch (error) {
      this.bulkErrorState.set(this.toErrorMessage(error, 'Bulk action failed.'));
      return null;
    } finally {
      this.bulkActionLoadingState.set(false);
    }
  }

  private async runProductAction(productId: string, action: () => Promise<void>): Promise<boolean> {
    this.actionLoadingState.set(true);
    this.errorState.set(null);

    try {
      await action();
      await this.fetchProducts(true);
      this.selectedProductIdState.set(productId);
      return true;
    } catch (error) {
      this.errorState.set(this.toErrorMessage(error, 'Product action failed.'));
      return false;
    } finally {
      this.actionLoadingState.set(false);
    }
  }

  private scheduleReload(): void {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }

    this.searchDebounceTimer = setTimeout(() => {
      void this.fetchProducts();
    }, SEARCH_DEBOUNCE_MS);
  }

  /** The filters (search, status, sort, internal category, …) the list is currently showing. */
  private currentListFilters() {
    const status = this.statusFilterState().trim();
    const sortBy = this.sortByState();
    const categoryId = this.categoryFilterState();
    const collectionId = this.collectionFilterState();
    const supplierMappingProductIds = this.supplierMappingFilterProductIdsState();
    return {
      searchTerm: this.searchTermState(),
      ...(status ? { status: status as ProductStatus } : {}),
      ...(sortBy ? { sortBy } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(collectionId ? { collectionId } : {}),
      ...(supplierMappingProductIds ? { productIds: supplierMappingProductIds } : {}),
      ...(this.pendingMergeOnlyState() ? { pendingMergeOnly: true } : {}),
      ...(this.favoritesOnlyState() ? { favoritesOnly: true } : {}),
    };
  }

  /**
   * The ids of the products the admin selected — or, with "select all matching", of every product the current filters
   * match (pages of 200, capped at `cap`). Used by actions that need the ids themselves, like attaching a promo code.
   */
  async resolveSelectedProductIds(cap = 5000): Promise<readonly string[]> {
    if (!this.selectAllMatchingState()) {
      return [...this.bulkSelectedIdsState()];
    }

    return this.matchingProductIds(cap);
  }

  private async matchingProductIds(cap: number): Promise<readonly string[]> {
    const ids: string[] = [];
    for (let pageNumber = 1; ids.length < cap; pageNumber++) {
      const page = await firstValueFrom(
        this.api.getProducts({ pageNumber, pageSize: 200, ...this.currentListFilters() }),
      );
      const items = page.items ?? [];
      ids.push(...items.map((item) => item.id));
      if (items.length === 0 || ids.length >= (page.totalCount ?? 0)) {
        break;
      }
    }

    return ids.slice(0, cap);
  }

  private async fetchProducts(force = false): Promise<void> {
    this.loadingState.set(true);
    this.errorState.set(null);

    try {
      const requestedPageNumber = this.pageNumberState();
      const result = await firstValueFrom(
        this.api.getProducts({
          pageNumber: this.pageNumberState(),
          pageSize: this.pageSizeState(),
          ...this.currentListFilters(),
        }),
      );

      const items = result.items ?? [];
      const totalCount = result.totalCount ?? 0;
      const pageSize = result.pageSize ?? this.pageSizeState();

      // A restored (or stale) page can land past the end of the dataset once items are
      // deleted/merged/filtered elsewhere — clamp to the last valid page instead of showing an
      // empty list.
      if (items.length === 0 && totalCount > 0 && requestedPageNumber > 1) {
        const lastPage = Math.max(1, Math.ceil(totalCount / Math.max(pageSize, 1)));
        if (lastPage < requestedPageNumber) {
          this.pageNumberState.set(lastPage);
          return this.fetchProducts(force);
        }
      }

      this.itemsState.set(items);
      this.totalCountState.set(totalCount);
      this.pageNumberState.set(result.pageNumber ?? this.pageNumberState());
      this.pageSizeState.set(pageSize);
      this.hasLoaded = true;
      this.syncSelection(items);
      void this.refreshMappingStatusForVisibleProducts(items);
      if (requestedPageNumber === 1) {
        // Only re-fetch tab badge counts on a fresh filter/search (not on every page/sort change) —
        // a page-1 request is exactly what setSearchTerm/setStatusFilter/setCollectionFilter/setSort
        // all force via pageNumberState.set(1) before calling here.
        void this.refreshStatusCounts();
      }
    } catch (error) {
      this.itemsState.set([]);
      this.totalCountState.set(0);
      this.selectedProductIdState.set(null);
      this.errorState.set(this.toErrorMessage(error, 'Failed to load products.'));
    } finally {
      this.loadingState.set(false);
    }
  }

  /** Per-row Supplier badge data for whatever page is currently on screen — a separate, best-effort
   * call so a Suppliers-module hiccup never blocks the product list itself from loading. */
  private async refreshMappingStatusForVisibleProducts(items: readonly Product[]): Promise<void> {
    if (items.length === 0) {
      return;
    }

    try {
      const statusByProductId = await firstValueFrom(
        this.apiClient.post<Readonly<Record<string, ProductSupplierMappingStatusDto>>>(
          SUPPLIERS_API.productMappingStatus,
          { productIds: items.map((p) => p.id) },
        ),
      );
      this.mappingStatusByProductIdState.set(new Map(Object.entries(statusByProductId)));
    } catch {
      // Best-effort enrichment only — the product list itself already loaded successfully.
    }
  }

  /** Badge counts for the status tabs — scoped by search/collection like the main list, but never
   * by status itself, so every tab shows its own count regardless of which one is active. Best-effort:
   * a failure here just leaves the tab badges stale/hidden, never blocks the product list. */
  private async refreshStatusCounts(): Promise<void> {
    try {
      const counts = await firstValueFrom(
        this.api.getProductStatusCounts({
          searchTerm: this.searchTermState().trim() || undefined,
          collectionId: this.collectionFilterState() ?? undefined,
          categoryId: this.categoryFilterState() ?? undefined,
        }),
      );
      this.statusCountsState.set(counts);
    } catch {
      // Best-effort enrichment only.
    }
  }

  private syncSelection(items: readonly Product[]): void {
    const selectedId = this.selectedProductIdState();

    if (selectedId && !items.some((product) => product.id === selectedId)) {
      this.selectedProductIdState.set(null);
    }
  }

  private toErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof ApiError) {
      if (error.status === 401 || error.status === 403) {
        return 'You do not have permission to update products. Sign in with an admin account.';
      }

      return error.message;
    }

    return fallback;
  }
}
