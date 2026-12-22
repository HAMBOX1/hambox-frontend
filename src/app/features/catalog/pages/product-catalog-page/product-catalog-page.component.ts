import {
  ChangeDetectionStrategy,
  Component,
  computed,
  HostListener,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { BulkEditService } from '../../bulk-edit/bulk-edit.service';
import { StructureService } from '../../structure/structure.service';
import { ProductVariantDto } from '../../models/inventory-api.model';
import { ActivatedRoute, Router } from '@angular/router';
import { MenuItem, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DrawerModule } from 'primeng/drawer';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { RadioButtonModule } from 'primeng/radiobutton';
import { firstValueFrom } from 'rxjs';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { FilterDefinition, FilterAssignMode, FilterLibraryApiService } from '../../services/filter-library-api.service';
import { ToastModule } from 'primeng/toast';
import { TableLazyLoadEvent } from 'primeng/table';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { PERMISSIONS } from '../../../../core/permissions/permission.constants';
import { PermissionService } from '../../../../core/permissions/permission.service';
import { CatalogSheetActionsComponent } from '../../components/catalog-sheet-actions/catalog-sheet-actions.component';
import { ProductCatalogToolbarComponent } from '../../components/product-catalog-toolbar/product-catalog-toolbar.component';
import { ProductCatalogStatusTabsComponent } from '../../components/product-catalog-status-tabs/product-catalog-status-tabs.component';
import {
  ProductCatalogTableComponent,
  ProductFieldEdit,
  ProductStatusEdit,
} from '../../components/product-catalog-table/product-catalog-table.component';
import { ProductCatalogCardsComponent } from '../../components/product-catalog-cards/product-catalog-cards.component';
import { ProductDetailPanelComponent } from '../../components/product-detail-panel/product-detail-panel.component';
import { ProductPromoDialogComponent } from '../../components/product-promo-dialog/product-promo-dialog.component';
import { QuickAddStockDialogComponent } from '../../components/quick-add-stock-dialog/quick-add-stock-dialog.component';
import {
  ProductMergeConfirmEvent,
  ProductMergeDialogComponent,
  ProductMergeTarget,
} from '../../components/product-merge-dialog/product-merge-dialog.component';
import {
  BulkFulfillmentMode,
  PriceAdjustmentMode,
  Product,
  ProductSortBy,
  ProductStatus,
} from '../../models/product.model';
import {
  AdminProductsViewMode,
  AdminProductsViewModeService,
} from '../../services/admin-products-view-mode.service';
import { ProductCatalogFacade } from '../../services/product-catalog.facade';
import {
  SupplierCatalogSearchDrawerComponent,
  SupplierCatalogSearchDrawerTarget,
} from '../../../admin/suppliers/components/supplier-catalog-search-drawer/supplier-catalog-search-drawer.component';
import {
  AdminActionMenuComponent,
  AdminBulkBarComponent,
  AdminConfirmDialogComponent,
  AdminErrorAlertComponent,
  AdminIconButtonComponent,
  AdminPageHeaderComponent,
} from '../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../shared/components/admin/admin-breadcrumb.helpers';
import { HasPermissionDirective } from '../../../../shared/directives/has-permission.directive';
import { computeRangeIds } from '../../../../shared/utils/selection.utils';

/** Above this many matching products, "Show all" warns before loading — see `showAllRows`. */
const SHOW_ALL_WARN_THRESHOLD = 300;

const SORT_FIELD_TO_ENUM: Record<string, { asc: ProductSortBy; desc: ProductSortBy }> = {
  nameEn: { asc: 'NameAsc', desc: 'NameDesc' },
  categoryName: { asc: 'CategoryAsc', desc: 'CategoryDesc' },
  price: { asc: 'PriceAsc', desc: 'PriceDesc' },
  status: { asc: 'StatusAsc', desc: 'StatusDesc' },
  availableStock: { asc: 'StockAsc', desc: 'StockDesc' },
  costPrice: { asc: 'CostAsc', desc: 'CostDesc' },
  margin: { asc: 'MarginAsc', desc: 'MarginDesc' },
};

const SORT_ENUM_TO_FIELD: Partial<Record<ProductSortBy, { field: string; order: number }>> = {
  PriceAsc: { field: 'price', order: 1 },
  PriceDesc: { field: 'price', order: -1 },
  NameAsc: { field: 'nameEn', order: 1 },
  NameDesc: { field: 'nameEn', order: -1 },
  CategoryAsc: { field: 'categoryName', order: 1 },
  CategoryDesc: { field: 'categoryName', order: -1 },
  StatusAsc: { field: 'status', order: 1 },
  StatusDesc: { field: 'status', order: -1 },
  StockAsc: { field: 'availableStock', order: 1 },
  StockDesc: { field: 'availableStock', order: -1 },
  CostAsc: { field: 'costPrice', order: 1 },
  CostDesc: { field: 'costPrice', order: -1 },
  MarginAsc: { field: 'margin', order: 1 },
  MarginDesc: { field: 'margin', order: -1 },
};

@Component({
  selector: 'app-product-catalog-page',
  standalone: true,
  imports: [
    FormsModule,
    ButtonModule,
    DialogModule,
    DrawerModule,
    InputNumberModule,
    InputTextModule,
    RadioButtonModule,
    SelectModule,
    MultiSelectModule,
    ToastModule,
    HasPermissionDirective,
    CatalogSheetActionsComponent,
    ProductCatalogToolbarComponent,
    ProductCatalogStatusTabsComponent,
    ProductCatalogTableComponent,
    ProductCatalogCardsComponent,
    ProductDetailPanelComponent,
    QuickAddStockDialogComponent,
    ProductPromoDialogComponent,
    ProductMergeDialogComponent,
    SupplierCatalogSearchDrawerComponent,
    AdminActionMenuComponent,
    AdminBulkBarComponent,
    AdminPageHeaderComponent,
    AdminErrorAlertComponent,
    AdminConfirmDialogComponent,
    AdminIconButtonComponent,
    TranslatePipe,
  ],
  providers: [MessageService],
  templateUrl: './product-catalog-page.component.html',
  styleUrl: './product-catalog-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductCatalogPageComponent implements OnInit {
  private readonly facade = inject(ProductCatalogFacade);
  private readonly filterApi = inject(FilterLibraryApiService);
  private readonly messageService = inject(MessageService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly bulkEdit = inject(BulkEditService);
  private readonly structure = inject(StructureService);
  private readonly route = inject(ActivatedRoute);
  private readonly viewModeService = inject(AdminProductsViewModeService);
  private readonly permissionService = inject(PermissionService);

  protected readonly permissions = PERMISSIONS;
  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.CATALOG_PAGE.TITLE' });

  protected readonly items = this.facade.items;
  protected readonly loading = this.facade.loading;
  protected readonly searchTerm = this.facade.searchTerm;
  protected readonly statusFilter = this.facade.statusFilter;
  protected readonly statusCounts = this.facade.statusCounts;
  protected readonly pendingMergeOnly = this.facade.pendingMergeOnly;
  protected readonly favoritesOnly = this.facade.favoritesOnly;
  protected readonly error = this.facade.error;
  protected readonly totalCount = this.facade.totalCount;
  protected readonly pageSize = this.facade.pageSize;
  protected readonly selectedProduct = this.facade.selectedProduct;
  protected readonly selectedProductId = this.facade.selectedProductId;
  protected readonly hasActiveSearch = this.facade.hasActiveSearch;
  protected readonly hasActiveFilters = this.facade.hasActiveFilters;
  protected readonly updatingStatus = this.facade.updatingStatus;
  protected readonly actionLoading = this.facade.actionLoading;
  protected readonly statusError = this.facade.statusError;

  protected readonly categoryOptions = this.facade.categoryOptions;
  protected readonly collectionOptions = this.facade.collectionOptions;
  protected readonly collectionFilter = this.facade.collectionFilter;
  protected readonly categoryFilter = this.facade.categoryFilter;
  protected readonly supplierMappingFilter = this.facade.supplierMappingFilter;
  protected readonly mappingStatusByProductId = this.facade.mappingStatusByProductId;
  protected readonly viewMode = this.viewModeService.mode;

  protected readonly deleteDialogOpen = signal(false);
  protected readonly promoteStockConfirmTarget = signal<Product | null>(null);
  protected readonly duplicateDialogOpen = signal(false);
  protected readonly duplicateNameSuffix = signal(' Copy');
  protected readonly actionTarget = signal<Product | null>(null);
  protected readonly quickStockProduct = signal<Product | null>(null);
  protected readonly quickStockVariantId = signal<string | null>(null);
  /** "Add promo code": open flag, and the single product it is for (null = the bulk selection). */
  protected readonly promoDialogOpen = signal(false);
  protected readonly promoProduct = signal<Product | null>(null);
  /** Resolves the product ids to attach a promo code to — one product, or the (possibly "all matching") selection. */
  protected readonly promoResolveIds = async (): Promise<readonly string[]> => {
    const single = this.promoProduct();
    return single ? [single.id] : this.facade.resolveSelectedProductIds();
  };
  protected readonly chatDeliveryDialogOpen = signal(false);
  protected readonly chatDeliveryTarget = signal<Product | null>(null);
  protected readonly chatDeliveryCapacity = signal(100);
  protected readonly deliveryKind = signal<'chat' | 'instant'>('chat');
  protected readonly instantStockAcknowledged = signal(false);
  /** Set when the dialog was opened for one sub-product (variant) instead of the whole product. */
  protected readonly chatDeliveryVariant = signal<ProductVariantDto | null>(null);
  private readonly catalogTable = viewChild(ProductCatalogTableComponent);

  protected readonly instantStockCount = computed(() => {
    const variant = this.chatDeliveryVariant();
    return variant ? variant.availableStock : (this.chatDeliveryTarget()?.availableStock ?? 0);
  });

  /** Switching a product that currently sells instant codes to On-Delivery: warn first. The codes are kept
   * (hidden from customers) and come back when switching to Instant stock again. */
  protected readonly hidesInstantStock = computed(() => {
    const product = this.chatDeliveryTarget();
    const variant = this.chatDeliveryVariant();
    if (variant) {
      return this.deliveryKind() === 'chat' && variant.fulfillmentMode !== 'ChatDelivery' && variant.availableStock > 0;
    }

    return (
      this.deliveryKind() === 'chat' &&
      !!product &&
      !product.hasChatDeliveryVariant &&
      (product.availableStock ?? 0) > 0
    );
  });
  protected readonly chatDeliveryError = this.facade.error;
  protected readonly mappingDrawerTarget = signal<SupplierCatalogSearchDrawerTarget | null>(null);

  // Bulk selection (product list)
  protected readonly bulkSelectedIds = this.facade.bulkSelectedIds;
  protected readonly bulkSelectedCount = this.facade.bulkSelectedCount;
  protected readonly isAllPageSelected = this.facade.isAllPageSelected;
  protected readonly canOfferSelectAllMatching = this.facade.canOfferSelectAllMatching;
  protected readonly selectAllMatchingActive = this.facade.selectAllMatchingActive;
  protected readonly bulkActionLoading = this.facade.bulkActionLoading;
  private readonly bulkAnchorId = signal<string | null>(null);

  protected readonly bulkDeleteDialogOpen = signal(false);
  protected readonly bulkDuplicateDialogOpen = signal(false);
  protected readonly bulkCategoryDialogOpen = signal(false);
  protected readonly bulkPriceDialogOpen = signal(false);
  protected readonly bulkFulfillmentDialogOpen = signal(false);
  protected readonly bulkFulfillmentMode = signal<BulkFulfillmentMode>('ChatDelivery');
  protected readonly bulkMarginDialogOpen = signal(false);
  /** The storefront-badge dialog: one product (row menu) or the whole bulk selection (`badgeTarget` null). */
  protected readonly badgeDialogOpen = signal(false);
  protected readonly badgeTarget = signal<Product | null>(null);
  protected readonly badgeTextEn = signal('');
  protected readonly badgeTextAr = signal('');
  /** The colour of the note (#rrggbb); null = the store's default green. */
  protected readonly badgeColor = signal<string | null>(null);
  protected readonly badgeSwatches: readonly string[] = ['#f5b840', '#ff6b6b', '#4da3ff', '#b58cff', '#ffffff'];
  protected readonly bulkMarginValue = signal<number | null>(null);
  protected readonly bulkOldPriceDialogOpen = signal(false);
  protected readonly bulkLimitsDialogOpen = signal(false);
  protected readonly bulkFiltersDialogOpen = signal(false);
  protected readonly bulkFilterList = signal<readonly FilterDefinition[]>([]);
  protected readonly bulkFilterKey = signal<string | null>(null);
  protected readonly bulkFilterValues = signal<readonly string[]>([]);
  protected readonly bulkFilterMode = signal<FilterAssignMode>('Merge');
  protected readonly bulkFilterBusy = signal(false);
  protected readonly bulkFilterModes: readonly { label: string; value: FilterAssignMode }[] = [
    { label: 'Add these values (keep the existing ones)', value: 'Merge' },
    { label: 'Replace the existing values with these', value: 'Replace' },
    { label: 'Remove these values', value: 'Remove' },
  ];
  protected readonly bulkFilterValueChoices = computed(
    () => this.bulkFilterList().find((filter) => filter.key === this.bulkFilterKey())?.values ?? [],
  );
  protected readonly bulkLimitPerOrder = signal<number | null>(null);
  protected readonly bulkLimitPerDay = signal<number | null>(null);
  protected readonly bulkLimitReview = signal(false);
  protected readonly bulkLimitExemptMembers = signal(false);
  protected readonly bulkOldPriceValue = signal<number | null>(null);
  protected readonly bulkAssignCollectionDialogOpen = signal(false);
  protected readonly bulkRemoveCollectionDialogOpen = signal(false);
  protected readonly bulkCreateCollectionDialogOpen = signal(false);
  protected readonly bulkMergeDialogOpen = signal(false);
  protected readonly bulkMergeNeedsStockConfirm = signal(false);
  /** Caches the id of a just-created "new product" merge target across the stock-loss-confirmation
   * retry round trip (see `confirmBulkMerge`), so retrying never creates a second empty product. */
  protected readonly createdMergeTargetId = signal<string | null>(null);
  protected readonly showAllConfirmDialogOpen = signal(false);
  protected readonly bulkDuplicateSuffix = signal(' Copy');
  protected readonly bulkTargetCategoryId = signal<string | null>(null);
  protected readonly bulkPriceMode = signal<PriceAdjustmentMode>('IncreasePercent');
  protected readonly bulkPriceValue = signal<number | null>(null);
  /** A percent change must be above 0 (a decrease at most 100); a fixed price just has to be a number. The server enforces the same rules. */
  protected readonly bulkPriceInvalid = computed(() => {
    const value = this.bulkPriceValue();
    if (value === null || value < 0) {
      return true;
    }

    const mode = this.bulkPriceMode();
    return mode !== 'SetFixed' && (value === 0 || (mode === 'DecreasePercent' && value > 100));
  });
  protected readonly bulkTargetCollectionId = signal<string | null>(null);
  protected readonly bulkNewCollectionName = signal('');

  /** Bulk-selected products resolvable against the currently loaded page. Merge intentionally never
   * targets "select all matching filter" (the admin must see exactly what they're merging), and it
   * only works when every checked id is actually present on the current page — if selection spans
   * pages (rare, since it survives navigation), the merge action stays hidden rather than silently
   * merging a subset the admin didn't visually confirm. */
  protected readonly mergeableSelectedProducts = computed(() => {
    const selected = this.bulkSelectedIds();
    return this.items().filter((product) => selected.has(product.id));
  });

  protected readonly canBulkMerge = computed(
    () =>
      !this.selectAllMatchingActive() &&
      this.bulkSelectedIds().size >= 2 &&
      this.mergeableSelectedProducts().length === this.bulkSelectedIds().size,
  );

  protected readonly bulkMoreMenuItems = computed<MenuItem[]>(() => {
    const t = (key: string) => this.translate.instant(key);
    const items: MenuItem[] = [];
    if (this.permissionService.hasPermission(this.permissions.Catalog.Products.Create)) {
      items.push({
        label: t('ADMIN.CATALOG_PAGE.ACTIONS.DUPLICATE'),
        icon: 'pi pi-copy',
        command: () => this.bulkDuplicateDialogOpen.set(true),
      });
    }
    if (this.permissionService.hasPermission(this.permissions.Catalog.Products.Edit)) {
      if (this.permissionService.hasPermission(this.permissions.Catalog.Inventory.Edit)) {
        items.push({
          label: t('ADMIN.CATALOG_STRUCTURE.OPEN_PRODUCTS'),
          icon: 'pi pi-sitemap',
          // It works on products picked by hand, never on "everything that matches".
          disabled: this.selectAllMatchingActive(),
          command: () => this.openStructure(),
        });
      }
      items.push({
        label: t('ADMIN.CATALOG_PAGE.BULK.CHANGE_CATEGORY'),
        icon: 'pi pi-tag',
        command: () => this.bulkCategoryDialogOpen.set(true),
      });
      items.push({
        label: t('ADMIN.CATALOG_PAGE.BULK.ADJUST_PRICE'),
        icon: 'pi pi-dollar',
        command: () => this.bulkPriceDialogOpen.set(true),
      });
      items.push({
        label: t('ADMIN.CATALOG_PAGE.BULK.SET_BADGE'),
        icon: 'pi pi-tag',
        command: () => this.openBadgeDialog(null),
      });
      items.push({
        label: t('ADMIN.CATALOG_PAGE.BULK.SET_OLD_PRICE'),
        icon: 'pi pi-tag',
        command: () => this.bulkOldPriceDialogOpen.set(true),
      });
      items.push({
        label: 'Set filter values',
        icon: 'pi pi-filter',
        command: () => {
          this.bulkFilterKey.set(null);
          this.bulkFilterValues.set([]);
          this.bulkFilterMode.set('Merge');
          this.bulkFiltersDialogOpen.set(true);
          void firstValueFrom(this.filterApi.list()).then((list) => this.bulkFilterList.set(list)).catch(() => this.bulkFilterList.set([]));
        },
      });
      items.push({
        label: 'Set purchase limits',
        icon: 'pi pi-shield',
        command: () => {
          this.bulkLimitPerOrder.set(null);
          this.bulkLimitPerDay.set(null);
          this.bulkLimitReview.set(false);
          this.bulkLimitExemptMembers.set(false);
          this.bulkLimitsDialogOpen.set(true);
        },
      });
      items.push({
        label: t('ADMIN.CATALOG_PAGE.BULK.SET_MARGIN'),
        icon: 'pi pi-percentage',
        command: () => this.bulkMarginDialogOpen.set(true),
      });
      items.push({
        label: t('ADMIN.CATALOG_PAGE.BULK.SET_FULFILLMENT'),
        icon: 'pi pi-comments',
        command: () => this.bulkFulfillmentDialogOpen.set(true),
      });
      if (this.canBulkMerge()) {
        items.push({
          label: t('ADMIN.CATALOG_PAGE.BULK.MERGE'),
          icon: 'pi pi-sitemap',
          command: () => this.openBulkMergeDialog(),
        });
      }
    }
    if (this.permissionService.hasPermission(this.permissions.Promotions.Edit)) {
      items.push({
        label: t('ADMIN.CATALOG_PAGE.PROMO.APPLY_PROMO'),
        icon: 'pi pi-percentage',
        command: () => this.openPromoDialog(null),
      });
    }
    if (this.permissionService.hasPermission(this.permissions.Catalog.Collections.Edit)) {
      items.push({
        label: t('ADMIN.CATALOG_PAGE.BULK.ASSIGN_COLLECTION'),
        icon: 'pi pi-folder',
        command: () => this.bulkAssignCollectionDialogOpen.set(true),
      });
      items.push({
        label: t('ADMIN.CATALOG_PAGE.BULK.REMOVE_COLLECTION'),
        icon: 'pi pi-folder-open',
        command: () => this.bulkRemoveCollectionDialogOpen.set(true),
      });
    }
    if (this.permissionService.hasPermission(this.permissions.Catalog.Collections.Create)) {
      items.push({
        label: t('ADMIN.CATALOG_PAGE.BULK.CREATE_COLLECTION_FROM_SELECTION'),
        icon: 'pi pi-plus-circle',
        command: () => this.bulkCreateCollectionDialogOpen.set(true),
      });
    }
    items.push({
      label: t('ADMIN.CATALOG_PAGE.BULK.EXPORT'),
      icon: 'pi pi-download',
      command: () => void this.bulkExport(),
    });
    items.push({
      label: t('ADMIN.CATALOG_PAGE.BULK.MANAGE_INVENTORY'),
      icon: 'pi pi-box',
      command: () => this.bulkOpenInventory(),
    });
    return items;
  });

  protected readonly tableFirst = computed(
    () => (this.facade.pageNumber() - 1) * this.facade.pageSize(),
  );

  protected readonly sortField = computed(() => {
    const sortBy = this.facade.sortBy();
    return sortBy ? SORT_ENUM_TO_FIELD[sortBy]?.field : undefined;
  });

  protected readonly sortOrder = computed(() => {
    const sortBy = this.facade.sortBy();
    return sortBy ? (SORT_ENUM_TO_FIELD[sortBy]?.order ?? 0) : 0;
  });

  protected readonly listStats = computed(() => {
    // Whole-catalogue counts from the server; the loaded page alone would under-count once the
    // list spans more than one page.
    const counts = this.statusCounts();
    if (counts) {
      return {
        total: counts.all,
        active: counts.active,
        draft: counts.draft,
        needsAttention: counts.draft + counts.inactive,
      };
    }

    const items = this.items();

    return {
      total: this.totalCount(),
      active: items.filter((product) => product.status === 'Active').length,
      draft: items.filter((product) => product.status === 'Draft').length,
      needsAttention: items.filter(
        (product) => product.status === 'Draft' || product.status === 'Inactive',
      ).length,
    };
  });

  protected readonly drawerVisible = computed(() => this.selectedProductId() !== null);

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    const categoryId = query.get('categoryId');
    const collectionId = query.get('collectionId');
    if (categoryId || collectionId) {
      // "View products" on a category page. The address is tidied afterwards, so coming back from a product keeps the filters
      // the admin has chosen since.
      this.facade.showOnly({ categoryId, collectionId });
      void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    } else {
      void this.facade.reload();
    }
    void this.facade.loadCategoryOptions();
    void this.facade.loadCollectionOptions();
  }

  protected onSearchChange(term: string): void {
    this.facade.setSearchTerm(term);
  }

  protected onStatusFilterChange(status: ProductStatus | ''): void {
    this.facade.setStatusFilter(status);
  }

  protected onPendingMergeTabSelected(): void {
    this.facade.setPendingMergeOnly(true);
  }

  protected onFavoritesTabSelected(): void {
    this.facade.setFavoritesOnly(true);
  }

  protected async onToggleFavorite(product: Product): Promise<void> {
    await this.facade.toggleFavorite(product.id, !product.isFavorite);
  }

  protected openStructure(): void {
    const productIds = [...this.bulkSelectedIds()];
    this.structure.target = {
      productIds,
      products: this.mergeableSelectedProducts().map((p) => ({ id: p.id, name: p.nameEn || p.nameAr })),
      returnUrl: this.router.url,
    };
    void this.router.navigateByUrl('/admin/products/structure');
  }

  protected openBulkEdit(): void {
    this.bulkEdit.target = {
      selection: this.facade.currentBulkSelection(), count: this.bulkSelectedCount(), scope: 'Products', returnUrl: this.router.url,
    };
    void this.router.navigateByUrl('/admin/products/bulk-edit');
  }

  protected onCategoryFilterChange(categoryId: string | null): void {
    this.facade.setCategoryFilter(categoryId);
  }

  protected onCollectionFilterChange(collectionId: string | null): void {
    this.facade.setCollectionFilter(collectionId);
  }

  protected onSupplierMappingFilterChange(status: string): void {
    void this.facade.setSupplierMappingFilter(status);
  }

  protected onMappingOpenRequested(product: Product): void {
    this.mappingDrawerTarget.set({ productId: product.id, productName: product.nameEn || product.nameAr });
  }

  protected onMappingDrawerClosed(): void {
    this.mappingDrawerTarget.set(null);
  }

  protected onMappingCreated(): void {
    void this.facade.reload();
  }

  protected onClearFilters(): void {
    this.facade.clearFilters();
  }

  protected onPageChange(event: TableLazyLoadEvent): void {
    const rows = event.rows ?? this.facade.pageSize();

    const sortField = typeof event.sortField === 'string' ? event.sortField : null;
    if (sortField && event.sortOrder) {
      const mapping = SORT_FIELD_TO_ENUM[sortField];
      this.facade.setSort(mapping ? (event.sortOrder === 1 ? mapping.asc : mapping.desc) : null);
    } else {
      this.facade.setSort(null);
    }

    if (rows === -1) {
      // -1 is the "show all" sentinel (see showAllRows) — never reachable through the paginator's
      // own math, but guarded here defensively since PrimeNG still fires onLazyLoad after it.
      this.facade.setPage(1, -1);
      return;
    }

    const first = event.first ?? 0;
    const pageNumber = Math.floor(first / rows) + 1;
    this.facade.setPage(pageNumber, rows);
  }

  protected onCardsPageChange(event: { first: number; rows: number }): void {
    const pageNumber = Math.floor(event.first / event.rows) + 1;
    this.facade.setPage(pageNumber, event.rows);
  }

  /** "Show all" bypasses PrimeNG's own rows-per-page dropdown (which has no way to label an entry
   * "All") with a dedicated button that requests the backend's pageSize=-1 sentinel directly.
   * Neither view renders its rows virtually, so confirm first past a size where rendering every
   * row (with its thumbnail) at once would visibly stall the tab — verified in production: ~2500
   * products froze the page for 30+ seconds. */
  protected showAllRows(): void {
    if (this.totalCount() > SHOW_ALL_WARN_THRESHOLD) {
      this.showAllConfirmDialogOpen.set(true);
      return;
    }

    this.facade.setPage(1, -1);
  }

  protected confirmShowAllRows(): void {
    this.facade.setPage(1, -1);
    this.showAllConfirmDialogOpen.set(false);
  }

  protected onViewModeChange(mode: AdminProductsViewMode): void {
    this.viewModeService.setMode(mode);
  }

  /** Opens the quick "Add stock" dialog; the full variants editor stays one click away inside it. */
  protected navigateToStock(product: Product): void {
    this.quickStockVariantId.set(null);
    this.quickStockProduct.set(product);
  }

  /** The "+" on a variant row: same dialog, with that variant already selected. */
  protected navigateToVariantStock(product: Product, variantId: string): void {
    this.quickStockVariantId.set(variantId);
    this.quickStockProduct.set(product);
  }

  protected onCategoryCreated(): void {
    void this.facade.refreshCategoryOptions();
  }

  protected onCollectionCreated(): void {
    void this.facade.refreshCollectionOptions();
  }

  protected async onCollectionsEdit(event: {
    product: Product;
    collectionIds: readonly string[];
  }): Promise<void> {
    await this.onFieldEdit({ product: event.product, collectionIds: event.collectionIds });
  }

  protected reloadProducts(): void {
    void this.facade.reload();
  }

  protected async onFieldEdit(edit: ProductFieldEdit): Promise<void> {
    const { product, ...patch } = edit;
    const success = await this.facade.updateProductInline(product, patch);
    if (success) {
      this.messageService.add({
        severity: 'success',
        summary: this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.UPDATED_TITLE'),
        detail: this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.UPDATED_DETAIL', {
          name: product.nameEn,
        }),
        life: 3000,
      });
    } else {
      this.messageService.add({
        severity: 'error',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.UPDATE_FAILED'),
        detail: this.facade.error() ?? this.translate.instant('ADMIN.CATALOG_TOASTS.UPDATE_PRODUCT_FAILED'),
        life: 5000,
      });
    }
  }

  protected async onStatusEdit(edit: ProductStatusEdit): Promise<void> {
    const success = await this.facade.updateProductStatus(edit.product, edit.status);
    if (success) {
      this.messageService.add({
        severity: 'success',
        summary: this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.UPDATED_TITLE'),
        detail: this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.UPDATED_DETAIL', {
          name: edit.product.nameEn,
        }),
        life: 3000,
      });
    }
  }

  protected onProductSelect(productId: string): void {
    this.facade.selectProduct(productId);
  }

  protected onClosePanel(): void {
    this.facade.clearSelection();
  }

  protected onDrawerVisibleChange(visible: boolean): void {
    if (!visible) {
      this.onClosePanel();
    }
  }

  protected async onStatusChange(status: ProductStatus): Promise<void> {
    const product = this.selectedProduct();

    if (!product) {
      return;
    }

    const success = await this.facade.updateProductStatus(product, status);

    if (success) {
      const detail =
        status === 'Active'
          ? this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.PUBLISHED_DETAIL', {
              name: product.nameEn,
            })
          : this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.UPDATED_DETAIL', {
              name: product.nameEn,
            });

      this.messageService.add({
        severity: 'success',
        summary:
          status === 'Active'
            ? this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.PUBLISHED_TITLE')
            : this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.UPDATED_TITLE'),
        detail,
        life: 4000,
      });
    }
  }

  protected onManageMarketingPage(product: Product): void {
    void this.router.navigate(['/admin/page-builder'], {
      queryParams: { scope: 'product', targetId: product.id, targetName: product.nameEn },
    });
  }

  protected onPreviewProduct(product: Product): void {
    if (product.status !== 'Active') {
      this.messageService.add({
        severity: 'warn',
        summary: this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.PREVIEW_BLOCKED_TITLE'),
        detail: this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.PREVIEW_BLOCKED_DETAIL'),
        life: 4000,
      });
      return;
    }

    window.open(`/products/${product.id}`, '_blank', 'noopener');
  }

  protected openDuplicateDialog(product: Product | null = this.selectedProduct()): void {
    if (!product) {
      return;
    }

    this.actionTarget.set(product);
    this.duplicateNameSuffix.set(
      this.translate.instant('ADMIN.CATALOG_PAGE.DUPLICATE.DEFAULT_SUFFIX'),
    );
    this.duplicateDialogOpen.set(true);
  }

  protected async confirmDuplicate(): Promise<void> {
    const product = this.actionTarget();
    if (!product) {
      return;
    }

    const newId = await this.facade.duplicateProduct(
      product.id,
      this.duplicateNameSuffix().trim() || null,
    );
    if (newId) {
      this.messageService.add({
        severity: 'success',
        summary: this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.DUPLICATED_TITLE'),
        detail: this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.DUPLICATED_DETAIL'),
        life: 4000,
      });
      this.duplicateDialogOpen.set(false);
      void this.router.navigate(['/admin/products', newId, 'edit']);
      return;
    }

    this.messageService.add({
      severity: 'error',
      summary: this.translate.instant('ADMIN.CATALOG_TOASTS.DUPLICATE_FAILED'),
      detail: this.facade.error() ?? this.translate.instant('ADMIN.CATALOG_TOASTS.DUPLICATE_PRODUCT_FAILED'),
      life: 5000,
    });
  }

  protected openVariantChatDeliveryDialog(event: { product: Product; variant: ProductVariantDto }): void {
    this.chatDeliveryTarget.set(event.product);
    this.chatDeliveryVariant.set(event.variant);
    this.chatDeliveryCapacity.set(event.variant.fulfillmentMode === 'ChatDelivery' && event.variant.availableStock ? event.variant.availableStock : 100);
    this.deliveryKind.set('chat');
    this.instantStockAcknowledged.set(false);
    this.chatDeliveryDialogOpen.set(true);
  }

  protected openChatDeliveryDialog(product: Product): void {
    this.chatDeliveryVariant.set(null);
    this.chatDeliveryTarget.set(product);
    this.chatDeliveryCapacity.set(product.availableStock && product.hasChatDeliveryVariant ? product.availableStock : 100);
    this.deliveryKind.set('chat');
    this.instantStockAcknowledged.set(false);
    this.chatDeliveryDialogOpen.set(true);
  }

  protected async confirmChatDelivery(): Promise<void> {
    const product = this.chatDeliveryTarget();
    if (!product) {
      return;
    }

    if (this.hidesInstantStock() && !this.instantStockAcknowledged()) {
      return;
    }

    const instant = this.deliveryKind() === 'instant';
    const variantId = this.chatDeliveryVariant()?.id ?? null;
    const success = await this.facade.setChatDelivery(product.id, this.chatDeliveryCapacity(), instant, variantId);
    if (success) {
      this.messageService.add({
        severity: 'success',
        summary: instant ? this.translate.instant('ADMIN.CATALOG_TOASTS.INSTANT_STOCK') : this.translate.instant('ADMIN.CATALOG_TOASTS.ON_DELIVERY'),
        detail: instant
          ? 'This product now delivers instantly from its stocked codes. Make sure codes are imported.'
          : 'This product is now set to deliver via support chat.',
        life: 4000,
      });
      this.chatDeliveryDialogOpen.set(false);
      if (variantId) {
        this.catalogTable()?.reloadVariants(product.id);
      }
    }
  }

  protected requestDelete(product: Product | null = this.selectedProduct()): void {
    if (product) {
      this.actionTarget.set(product);
      this.deleteDialogOpen.set(true);
    }
  }

  protected async confirmDelete(): Promise<void> {
    const product = this.actionTarget();
    if (!product) {
      return;
    }

    const success = await this.facade.deleteProduct(product.id);
    if (success) {
      this.messageService.add({
        severity: 'success',
        summary: this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.DELETED_TITLE'),
        detail: this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.DELETED_DETAIL', {
          name: product.nameEn,
        }),
        life: 4000,
      });
      this.deleteDialogOpen.set(false);
    }
  }

  protected deleteDialogMessage(): string {
    const product = this.actionTarget();
    return product
      ? this.translate.instant('ADMIN.CATALOG_PAGE.DELETE.MESSAGE', { name: product.nameEn })
      : '';
  }

  /** Runs the actual merge for a single pending-merge row (existing `MergeProductsCommand`, one
   * source) — re-prompts via `promoteStockConfirmTarget` on the same stock-loss conflict the bulk
   * merge dialog handles, since this bypasses that dialog entirely. */
  protected async onPromoteToVariant(product: Product): Promise<void> {
    if (!product.pendingMergeIntoProductId) {
      return;
    }

    const { result, requiresStockLossConfirmation } = await this.facade.mergeProducts(
      product.pendingMergeIntoProductId,
      [product.id],
      false,
    );

    if (requiresStockLossConfirmation) {
      this.promoteStockConfirmTarget.set(product);
      return;
    }

    if (result) {
      this.messageService.add({
        severity: 'success',
        summary: this.translate.instant('ADMIN.CATALOG_PAGE.PENDING_MERGE.PROMOTE_ACTION'),
        detail: this.translate.instant('ADMIN.CATALOG_TOASTS.PRODUCTS_MERGED', { p0: result.mergedSourceCount }),
        life: 4000,
      });
    } else {
      this.messageService.add({
        severity: 'error',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.PROMOTE_FAILED'),
        detail: this.facade.bulkError() ?? this.translate.instant('ADMIN.CATALOG_TOASTS.PROMOTE_TO_VARIANT_FAILED'),
        life: 5000,
      });
    }
  }

  protected onPromoteStockConfirmVisibleChange(visible: boolean): void {
    if (!visible) {
      this.promoteStockConfirmTarget.set(null);
    }
  }

  protected async confirmPromoteStockLoss(): Promise<void> {
    const product = this.promoteStockConfirmTarget();
    if (!product?.pendingMergeIntoProductId) {
      return;
    }

    const { result } = await this.facade.mergeProducts(product.pendingMergeIntoProductId, [product.id], true);
    this.promoteStockConfirmTarget.set(null);

    if (result) {
      this.messageService.add({
        severity: 'success',
        summary: this.translate.instant('ADMIN.CATALOG_PAGE.PENDING_MERGE.PROMOTE_ACTION'),
        detail: this.translate.instant('ADMIN.CATALOG_TOASTS.PRODUCTS_MERGED', { p0: result.mergedSourceCount }),
        life: 4000,
      });
    } else {
      this.messageService.add({
        severity: 'error',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.PROMOTE_FAILED'),
        detail: this.facade.bulkError() ?? this.translate.instant('ADMIN.CATALOG_TOASTS.PROMOTE_TO_VARIANT_FAILED'),
        life: 5000,
      });
    }
  }

  protected async onUnlinkPendingMerge(product: Product): Promise<void> {
    const success = await this.facade.clearPendingMerge(product.id);
    if (success) {
      this.messageService.add({
        severity: 'success',
        summary: this.translate.instant('ADMIN.CATALOG_PAGE.PENDING_MERGE.UNLINK_ACTION'),
        detail: product.nameEn,
        life: 4000,
      });
    } else {
      this.messageService.add({
        severity: 'error',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.UNLINK_FAILED'),
        detail: this.facade.error() ?? this.translate.instant('ADMIN.CATALOG_TOASTS.UNLINK_PENDING_FAILED'),
        life: 5000,
      });
    }
  }

  protected async onRowArchive(product: Product): Promise<void> {
    const success = await this.facade.updateProductStatus(product, 'Archived');
    if (success) {
      this.messageService.add({
        severity: 'success',
        summary: this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.UPDATED_TITLE'),
        detail: this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.UPDATED_DETAIL', {
          name: product.nameEn,
        }),
        life: 4000,
      });
    }
  }

  protected async onRowUnarchive(product: Product): Promise<void> {
    const success = await this.facade.restoreProduct(product.id);
    if (success) {
      this.messageService.add({
        severity: 'success',
        summary: this.translate.instant('ADMIN.CATALOG_PAGE.ACTIONS.UNARCHIVE'),
        detail: this.translate.instant('ADMIN.CATALOG_PAGE.TOAST.UNARCHIVED'),
        life: 5000,
      });
      void this.facade.reload();
      return;
    }

    this.messageService.add({
      severity: 'error',
      summary: this.translate.instant('ADMIN.CATALOG_TOASTS.UNARCHIVE_FAILED'),
      detail: this.facade.error() ?? this.translate.instant('ADMIN.CATALOG_TOASTS.UNARCHIVE_PRODUCT_FAILED'),
      life: 5000,
    });
  }

  protected retryLoad(): void {
    void this.facade.reload();
  }

  protected navigateToCreate(): void {
    void this.router.navigate(['/admin/products/new']);
  }

  @HostListener('keydown.escape')
  protected onEscapeKey(): void {
    if (this.bulkSelectedCount() > 0) {
      this.facade.clearBulkSelection();
    }
  }

  @HostListener('keydown.control.a', ['$event'])
  @HostListener('keydown.meta.a', ['$event'])
  protected onSelectAllShortcut(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }

    event.preventDefault();
    this.facade.selectAllOnPage();
  }

  protected onBulkToggle(event: { productId: string; shiftKey: boolean }): void {
    if (event.shiftKey && this.bulkAnchorId()) {
      const orderedIds = this.items().map((product) => product.id);
      const range = computeRangeIds(orderedIds, this.bulkAnchorId()!, event.productId);
      this.facade.setBulkSelection([...new Set([...this.bulkSelectedIds(), ...range])]);
    } else {
      this.facade.toggleBulkSelect(event.productId);
    }

    this.bulkAnchorId.set(event.productId);
  }

  /** Checking "select all" on the header checkbox now jumps straight to "all N matching the
   * filter" whenever there's more beyond the loaded page, instead of requiring a second explicit
   * click on a separate "select all matching" prompt — see `selectPageOnly` for the fallback. */
  protected onBulkToggleAllPage(selectAll: boolean): void {
    if (selectAll) {
      if (this.totalCount() > this.items().length) {
        this.facade.selectAllMatchingFilter();
      } else {
        this.facade.selectAllOnPage();
      }
    } else {
      this.facade.clearBulkSelection();
    }
  }

  protected selectAllMatchingFilter(): void {
    this.facade.selectAllMatchingFilter();
  }

  /** Fallback for when the automatic "select all matching" escalation in `onBulkToggleAllPage`
   * wasn't what the admin wanted — narrows back down to just the currently loaded page. */
  protected selectPageOnly(): void {
    this.facade.selectAllOnPage();
  }

  protected clearBulkSelection(): void {
    this.facade.clearBulkSelection();
  }

  protected async bulkPublish(): Promise<void> {
    await this.runBulkAction(() => this.facade.bulkPublish(), 'Published');
  }

  protected async bulkUnpublish(): Promise<void> {
    await this.runBulkAction(() => this.facade.bulkUnpublish(), 'Unpublished');
  }

  protected async bulkArchive(): Promise<void> {
    await this.runBulkAction(() => this.facade.bulkArchive(), 'Archived');
  }

  protected requestBulkDelete(): void {
    this.bulkDeleteDialogOpen.set(true);
  }

  protected async confirmBulkDelete(): Promise<void> {
    await this.runBulkAction(() => this.facade.bulkDelete(), 'Deleted');
    this.bulkDeleteDialogOpen.set(false);
  }

  protected async confirmBulkDuplicate(): Promise<void> {
    await this.runBulkAction(
      () => this.facade.bulkDuplicate(this.bulkDuplicateSuffix().trim() || null),
      'Duplicated',
    );
    this.bulkDuplicateDialogOpen.set(false);
  }

  protected async confirmBulkCategoryChange(): Promise<void> {
    const categoryId = this.bulkTargetCategoryId();
    if (!categoryId) {
      return;
    }

    await this.runBulkAction(() => this.facade.bulkChangeCategory(categoryId), 'Category updated');
    this.bulkCategoryDialogOpen.set(false);
  }

  /** "+ Create New" shortcut inside the Assign dialog — swaps to the create-and-assign dialog
   * without losing the current bulk selection (selection state lives outside either dialog). */
  protected switchToCreateCollectionDialog(): void {
    this.bulkAssignCollectionDialogOpen.set(false);
    this.bulkCreateCollectionDialogOpen.set(true);
  }

  protected async confirmBulkAssignCollection(): Promise<void> {
    const collectionId = this.bulkTargetCollectionId();
    if (!collectionId) {
      return;
    }

    await this.runBulkAction(
      () => this.facade.bulkAssignCollection(collectionId),
      'Internal category assigned',
    );
    this.bulkAssignCollectionDialogOpen.set(false);
  }

  protected async confirmBulkRemoveCollection(): Promise<void> {
    const collectionId = this.bulkTargetCollectionId();
    if (!collectionId) {
      return;
    }

    await this.runBulkAction(
      () => this.facade.bulkRemoveCollection(collectionId),
      'Internal category removed',
    );
    this.bulkRemoveCollectionDialogOpen.set(false);
  }

  protected async confirmBulkCreateCollection(): Promise<void> {
    const name = this.bulkNewCollectionName().trim();
    if (!name) {
      return;
    }

    await this.runBulkAction(
      () => this.facade.createCollectionFromSelectionAndAssign(name),
      'Internal category created',
    );
    this.bulkCreateCollectionDialogOpen.set(false);
    this.bulkNewCollectionName.set('');
  }

  protected openBulkMergeDialog(): void {
    this.bulkMergeNeedsStockConfirm.set(false);
    this.createdMergeTargetId.set(null);
    this.bulkMergeDialogOpen.set(true);
  }

  /** Unlike the other confirmBulk* handlers this doesn't go through `runBulkAction` — a stock-loss
   * conflict from the backend must re-open the SAME dialog with a confirmation checkbox rather than
   * being treated as a terminal error, so `facade.mergeProducts` reports that case separately.
   * `event.mode === 'pending'` skips all of that: it just parks every source as a pending merge
   * (see `ProductCatalogFacade.setPendingMergeForSelection`), which never touches stock. */
  protected async confirmBulkMerge(event: ProductMergeConfirmEvent): Promise<void> {
    const targetProductId = await this.resolveMergeTargetId(event.target);
    if (!targetProductId) {
      return;
    }

    if (event.mode === 'pending') {
      const success = await this.facade.setPendingMergeForSelection(targetProductId, event.sourceProductIds);
      if (success) {
        this.bulkMergeDialogOpen.set(false);
        this.bulkMergeNeedsStockConfirm.set(false);
        this.createdMergeTargetId.set(null);
        this.messageService.add({
          severity: 'success',
          summary: this.translate.instant('ADMIN.CATALOG_PAGE.BULK.MARK_AS_PENDING_ACTION'),
          detail: this.translate.instant('ADMIN.CATALOG_TOASTS.PRODUCTS_MARKED_PENDING', { p0: event.sourceProductIds.length }),
          life: 4000,
        });
      } else {
        this.messageService.add({
          severity: 'error',
          summary: this.translate.instant('ADMIN.CATALOG_TOASTS.MARK_PENDING_FAILED'),
          detail: this.facade.bulkError() ?? this.translate.instant('ADMIN.CATALOG_TOASTS.MARK_PRODUCTS_PENDING_FAILED'),
          life: 5000,
        });
      }
      return;
    }

    const { result, requiresStockLossConfirmation } = await this.facade.mergeProducts(
      targetProductId,
      event.sourceProductIds,
      event.confirmStockLoss,
      event.variantLabels,
    );

    if (requiresStockLossConfirmation) {
      this.bulkMergeNeedsStockConfirm.set(true);
      return;
    }

    if (result) {
      this.bulkMergeDialogOpen.set(false);
      this.bulkMergeNeedsStockConfirm.set(false);
      this.createdMergeTargetId.set(null);
      this.messageService.add({
        severity: 'success',
        summary: this.translate.instant('ADMIN.CATALOG_PAGE.BULK.MERGE_ACTION'),
        detail: this.translate.instant('ADMIN.CATALOG_TOASTS.PRODUCTS_MERGED', { p0: result.mergedSourceCount }),
        life: 4000,
      });
    } else {
      this.messageService.add({
        severity: 'error',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.MERGE_FAILED'),
        detail: this.facade.bulkError() ?? this.translate.instant('ADMIN.CATALOG_TOASTS.MERGE_PRODUCTS_FAILED'),
        life: 5000,
      });
    }
  }

  /** Resolves the merge dialog's target choice to a real product id. For 'new', creates the
   * product on first call and caches the id in `createdMergeTargetId` so a stock-loss-confirmation
   * retry (see `confirmBulkMerge`) reuses it instead of creating a second empty product. */
  private async resolveMergeTargetId(target: ProductMergeTarget): Promise<string | null> {
    if (target.kind === 'existing') {
      return target.productId;
    }

    const cached = this.createdMergeTargetId();
    if (cached) {
      return cached;
    }

    const newId = await this.facade.createProduct(target.request);
    if (!newId) {
      this.messageService.add({
        severity: 'error',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.CREATE_FAILED'),
        detail: this.facade.bulkError() ?? this.translate.instant('ADMIN.CATALOG_TOASTS.CREATE_NEW_FAILED'),
        life: 5000,
      });
      return null;
    }

    this.createdMergeTargetId.set(newId);
    return newId;
  }

  protected async confirmBulkPriceAdjust(): Promise<void> {
    const value = this.bulkPriceValue();
    if (value === null || this.bulkPriceInvalid()) {
      return;
    }

    await this.runBulkAction(
      () => this.facade.bulkAdjustPrice(this.bulkPriceMode(), value),
      'Prices updated',
    );
    this.bulkPriceDialogOpen.set(false);
  }

  protected async onCollectionToggled(event: { product: Product; collectionId: string; assigned: boolean }): Promise<void> {
    const ok = await this.facade.setProductCollection(event.product.id, event.collectionId, event.assigned);
    if (!ok) {
      this.messageService.add({
        severity: 'error',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.UPDATE_FAILED'),
        detail: this.facade.error() ?? this.translate.instant('ADMIN.CATALOG_TOASTS.INTERNAL_CATEGORY_FAILED'),
        life: 5000,
      });
    }
  }

  protected async onSetFulfillment(event: { product: Product; mode: 'ManualOnly' | 'SupplierOnly' }): Promise<void> {
    const ok = await this.facade.setProductFulfillment(event.product.id, event.mode);
    this.messageService.add(
      ok
        ? { severity: 'success', summary: this.translate.instant('ADMIN.CATALOG_TOASTS.DELIVERY_UPDATED'), detail: event.product.nameEn, life: 3000 }
        : { severity: 'error', summary: this.translate.instant('ADMIN.CATALOG_TOASTS.DELIVERY_UPDATE_FAILED'), detail: this.facade.error() ?? this.translate.instant('ADMIN.CATALOG_TOASTS.TRY_AGAIN'), life: 5000 },
    );
  }

  protected openPromoDialog(product: Product | null): void {
    this.promoProduct.set(product);
    this.promoDialogOpen.set(true);
  }

  protected onPromoApplied(message: string): void {
    this.promoDialogOpen.set(false);
    this.messageService.add({
      severity: 'success',
      summary: this.translate.instant('ADMIN.CATALOG_PAGE.PROMO.APPLIED'),
      detail: message,
      life: 6000,
    });
  }

  protected openBadgeDialog(product: Product | null): void {
    this.badgeTarget.set(product);
    this.badgeTextEn.set(product?.badgeTextEn ?? '');
    this.badgeTextAr.set(product?.badgeTextAr ?? '');
    this.badgeColor.set(product?.badgeColor ?? null);
    this.badgeDialogOpen.set(true);
  }

  protected async confirmBadge(): Promise<void> {
    const product = this.badgeTarget();
    const en = this.badgeTextEn().trim();
    const ar = this.badgeTextAr().trim();

    if (product) {
      const ok = await this.facade.setProductBadge(product.id, en, ar, this.badgeColor());
      this.messageService.add(
        ok
          ? { severity: 'success', summary: en || ar ? this.translate.instant('ADMIN.CATALOG_TOASTS.BADGE_SAVED') : this.translate.instant('ADMIN.CATALOG_TOASTS.BADGE_CLEARED'), detail: product.nameEn, life: 3000 }
          : { severity: 'error', summary: this.translate.instant('ADMIN.CATALOG_TOASTS.BADGE_SAVE_FAILED'), detail: this.facade.error() ?? this.translate.instant('ADMIN.CATALOG_TOASTS.TRY_AGAIN'), life: 5000 },
      );
    } else {
      await this.runBulkAction(() => this.facade.bulkSetBadge(en, ar, this.badgeColor()), en || ar ? 'Badge saved' : 'Badge cleared');
    }

    this.badgeDialogOpen.set(false);
  }

  protected async confirmBulkFulfillment(): Promise<void> {
    await this.runBulkAction(
      () => this.facade.bulkSetFulfillment(this.bulkFulfillmentMode()),
      'Delivery mode updated',
    );
    this.bulkFulfillmentDialogOpen.set(false);
  }

  /** Tags (or untags) every selected product with values of one filter. Only the filter tags change. */
  protected async confirmBulkFilters(): Promise<void> {
    const key = this.bulkFilterKey();
    if (!key || this.bulkFilterValues().length === 0) {
      return;
    }

    this.bulkFilterBusy.set(true);
    try {
      const ids = await this.facade.resolveSelectedProductIds();
      const result = await firstValueFrom(this.filterApi.assign(ids, key, this.bulkFilterValues(), this.bulkFilterMode()));
      this.messageService.add({
        severity: 'success',
        summary: 'Filter values saved',
        detail: `${result.productsChanged} product(s) changed (${result.added} added, ${result.removed} removed).`,
        life: 5000,
      });
      this.bulkFiltersDialogOpen.set(false);
    } catch {
      this.messageService.add({ severity: 'error', summary: 'Could not save the filter values', life: 5000 });
    } finally {
      this.bulkFilterBusy.set(false);
    }
  }

  protected async confirmBulkLimits(): Promise<void> {
    await this.runBulkAction(
      () =>
        this.facade.bulkSetPurchaseControls({
          maxQuantityPerOrder: this.bulkLimitPerOrder() || null,
          maxQuantityPerUserPerDay: this.bulkLimitPerDay() || null,
          requiresManualReview: this.bulkLimitReview(),
          exemptMembers: this.bulkLimitExemptMembers(),
        }),
      'Purchase limits saved',
    );
    this.bulkLimitsDialogOpen.set(false);
  }

  protected async confirmBulkOldPrice(): Promise<void> {
    const value = this.bulkOldPriceValue();
    if (value === null) {
      return;
    }

    await this.runBulkAction(
      () => this.facade.bulkSetOldPrice(value),
      value === 0 ? 'Old price removed' : 'Old price set',
    );
    this.bulkOldPriceDialogOpen.set(false);
  }

  protected async confirmBulkMargin(): Promise<void> {
    const value = this.bulkMarginValue();
    if (value === null) {
      return;
    }

    await this.runBulkAction(() => this.facade.bulkSetMargin(value), 'Margin applied');
    this.bulkMarginDialogOpen.set(false);
  }

  protected readonly exportScope = () => this.facade.exportScope();

  /** Opens the export page on what this list shows: the ticked products or the filtered ones, not "everything" by surprise. */
  protected async navigateToExport(): Promise<void> {
    try {
      const exportScope = await this.exportScope();
      await this.router.navigate(['/admin/products/export'], { state: { exportScope, exportCount: this.exportCount() } });
    } catch {
      this.messageService.add({
        severity: 'error',
        summary: this.translate.instant('ADMIN.CATALOG_SHEETS.FAILED'),
        detail: this.translate.instant('ADMIN.CATALOG_TOASTS.TRY_AGAIN'),
        life: 6000,
      });
    }
  }

  private exportCount(): number {
    return this.bulkSelectedCount() || this.totalCount();
  }

  protected async bulkExport(): Promise<void> {
    const blob = await this.facade.exportSelected();
    if (!blob) {
      return;
    }

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `products-export-${Date.now()}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  /** Opens each selected product's Edit-page inventory tab in a new browser tab — capped so
   * "manage inventory for 400 selected products" doesn't try to spawn 400 tabs. */
  protected bulkOpenInventory(): void {
    const ids = this.selectAllMatchingActive() ? [] : [...this.bulkSelectedIds()];
    const cap = 10;

    if (this.selectAllMatchingActive() || ids.length > cap) {
      this.messageService.add({
        severity: 'warn',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.TOO_MANY_SELECTED'),
        detail: this.translate.instant('ADMIN.CATALOG_TOASTS.SELECT_FEWER', { p0: cap }),
      });
      return;
    }

    for (const id of ids) {
      window.open(`/admin/products/${id}/edit#variants`, '_blank');
    }
  }

  /** The callers pass an English verb; map it to its translated label (falls back to the raw text). */
  private bulkVerb(verb: string): string {
    const keys: Record<string, string> = {"Published":"Published","Unpublished":"Unpublished","Archived":"Archived","Deleted":"Deleted","Duplicated":"Duplicated","Category updated":"CategoryUpdated","Internal category assigned":"InternalCategoryAssigned","Internal category removed":"InternalCategoryRemoved","Internal category created":"InternalCategoryCreated","Prices updated":"PricesUpdated","Delivery mode updated":"DeliveryModeUpdated","Margin applied":"MarginApplied","Badge saved":"BadgeSaved","Badge cleared":"BadgeCleared"};
    const key = keys[verb];
    return key ? this.translate.instant(`ADMIN.CATALOG_TOASTS.BULK_VERBS.${key}`) : verb;
  }

  private async runBulkAction(
    action: () => Promise<{
      successCount: number;
      errorCount: number;
      errors: readonly string[];
    } | null>,
    verb: string,
  ): Promise<void> {
    const result = await action();
    if (!result) {
      return;
    }

    if (result.errorCount === 0) {
      this.messageService.add({
        severity: 'success',
        summary: this.bulkVerb(verb),
        detail: this.translate.instant(
          verb === 'Deleted' ? 'ADMIN.CATALOG_TOASTS.PRODUCTS_DELETED' : 'ADMIN.CATALOG_TOASTS.PRODUCTS_UPDATED',
          { p0: result.successCount },
        ),
        life: 4000,
      });
    } else {
      // Errors arrive as "<productId>: <reason>"; show the first reason so a refusal is never unexplained.
      const firstReason = result.errors[0]?.replace(/^[0-9a-f-]{36}:\s*/i, '') ?? '';
      this.messageService.add({
        severity: 'warn',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.WITH_ERRORS', { p0: this.bulkVerb(verb) }),
        detail:
          this.translate.instant('ADMIN.CATALOG_TOASTS.SUCCEEDED_FAILED', { p0: result.successCount, p1: result.errorCount }) +
          (firstReason ? ` ${firstReason}` : ''),
        life: 8000,
      });
    }
  }
}
