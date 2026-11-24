import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { Popover, PopoverModule } from 'primeng/popover';
import { SelectModule } from 'primeng/select';
import { TooltipModule } from 'primeng/tooltip';
import { MenuItem, MessageService } from 'primeng/api';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ApiError } from '../../../../core/models/api-error.model';
import { PERMISSIONS } from '../../../../core/permissions/permission.constants';
import { PermissionService } from '../../../../core/permissions/permission.service';
import {
  AdminActionMenuComponent,
  AdminDataTableShellComponent,
  AdminEmptyStateComponent,
  AdminIconButtonComponent,
  AdminLoadingSkeletonComponent,
  AdminMoneyInputComponent,
  AdminSearchBarComponent,
  AdminStatusBadgeComponent,
  AdminStatusTone,
} from '../../../../shared/components/admin';
import { HasPermissionDirective } from '../../../../shared/directives/has-permission.directive';
import { HamboxCurrencyPipe } from '../../../../shared/pipes/hambox-currency.pipe';
import { CategoryCreateFormComponent } from '../category-create-form/category-create-form.component';
import { VariantInstructionsDialogComponent } from '../variant-instructions-dialog/variant-instructions-dialog.component';
import { CollectionCreateFormComponent } from '../collection-create-form/collection-create-form.component';
import { ProductSupplierMappingStatusDto } from '../../../admin/suppliers/models/supplier.model';
import { CategoryOption, CreateCategoryRequest } from '../../models/category.model';
import { CollectionOption, CreateCollectionRequest } from '../../models/collection.model';
import { ProductVariantDto } from '../../models/inventory-api.model';
import { Product, ProductStatus } from '../../models/product.model';
import {
  CategoryApiService,
  createCategoryWithHierarchy,
} from '../../services/category-api.service';
import { CollectionApiService } from '../../services/collection-api.service';
import { InventoryApiService } from '../../services/inventory-api.service';
import { MobileViewportService } from '../../../../shared/services/mobile-viewport.service';
import {
  NAME_WIDTH_MAX_REM,
  NAME_WIDTH_MIN_REM,
  ProductColumnId,
  ProductTableColumnsService,
} from '../../services/product-table-columns.service';
import { resolveProductImageUrl } from '../../utils/product-image.utils';

type EditableField = 'name' | 'price' | 'cost' | 'member';
type VariantPriceField = 'cost' | 'sale' | 'member';

const STATUS_EDIT_OPTIONS: readonly ProductStatus[] = ['Draft', 'Active', 'Inactive', 'Archived'];

/** Toggleable columns other than the three price fields (which `visiblePriceFields` already
 * tracks) — used only to size `tableColspan`. */
const PRODUCT_TOGGLEABLE_NON_PRICE_COLUMNS: readonly ProductColumnId[] = [
  'stock',
  'sku',
  'margin',
  'eliteMargin',
  'category',
  'internalCategories',
  'status',
  'supplier',
];

export interface ProductFieldEdit {
  readonly product: Product;
  readonly nameEn?: string;
  readonly categoryId?: string;
  readonly additionalCategoryIds?: readonly string[];
  readonly collectionIds?: readonly string[];
  readonly price?: number;
}

export interface ProductStatusEdit {
  readonly product: Product;
  readonly status: ProductStatus;
}

@Component({
  selector: 'app-product-catalog-table',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    TableModule,
    ButtonModule,
    CheckboxModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    PopoverModule,
    SelectModule,
    TooltipModule,
    TranslatePipe,
    HasPermissionDirective,
    HamboxCurrencyPipe,
    AdminDataTableShellComponent,
    AdminStatusBadgeComponent,
    AdminEmptyStateComponent,
    AdminLoadingSkeletonComponent,
    AdminIconButtonComponent,
    AdminActionMenuComponent,
    AdminMoneyInputComponent,
    AdminSearchBarComponent,
    CategoryCreateFormComponent,
    CollectionCreateFormComponent,
    VariantInstructionsDialogComponent,
  ],
  templateUrl: './product-catalog-table.component.html',
  styleUrl: './product-catalog-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductCatalogTableComponent {
  private readonly permissionService = inject(PermissionService);
  private readonly translate = inject(TranslateService);
  private readonly categoryApi = inject(CategoryApiService);
  private readonly collectionApi = inject(CollectionApiService);
  private readonly inventoryApi = inject(InventoryApiService);
  private readonly messageService = inject(MessageService);
  protected readonly columns = inject(ProductTableColumnsService);
  private readonly router = inject(Router);
  protected readonly isMobile = inject(MobileViewportService).isMobile;

  protected readonly nameWidthMin = NAME_WIDTH_MIN_REM;
  protected readonly nameWidthMax = NAME_WIDTH_MAX_REM;

  protected readonly permissions = PERMISSIONS;

  readonly products = input.required<readonly Product[]>();
  readonly loading = input(false);
  readonly totalRecords = input(0);
  readonly pageSize = input(20);
  readonly first = input(0);
  readonly selectedProductId = input<string | null>(null);
  readonly searchActive = input(false);
  readonly categoryOptions = input<readonly CategoryOption[]>([]);
  readonly collectionOptions = input<readonly CollectionOption[]>([]);
  readonly mappingStatusByProductId = input<ReadonlyMap<string, ProductSupplierMappingStatusDto>>(new Map());
  readonly sortField = input<string | undefined>(undefined);
  readonly sortOrder = input(0);
  readonly bulkSelectedIds = input<ReadonlySet<string>>(new Set());
  readonly allPageSelected = input(false);
  /** True while "select all N matching the filter" is active — every loaded row counts as
   * selected even though `bulkSelectedIds` only tracks individually-toggled ids. */
  readonly selectAllMatchingActive = input(false);
  /** True while a prior inline edit (name/price/category) is still saving — blocks starting another
   * on the same row before its save+refetch resolves, which would otherwise race the row version. */
  readonly actionLoading = input(false);

  readonly createProduct = output<void>();

  readonly pageChange = output<TableLazyLoadEvent>();
  readonly productSelect = output<string>();
  readonly bulkToggle = output<{ productId: string; shiftKey: boolean }>();
  readonly bulkToggleAllPage = output<boolean>();
  readonly manageStock = output<Product>();
  /** The "+" on a variant row: opens the stock dialog with that variant already chosen. */
  readonly manageVariantStock = output<{ product: Product; variantId: string }>();
  readonly previewProduct = output<Product>();
  readonly duplicateProduct = output<Product>();
  readonly archiveProduct = output<Product>();
  readonly unarchiveProduct = output<Product>();
  readonly deleteProduct = output<Product>();
  /** Row actions for a product parked as a pending merge (see `pendingMergeIntoProductId`) — runs
   * the actual merge (existing `MergeProductsCommand`, single source) / unlinks it back to normal. */
  readonly promoteToVariant = output<Product>();
  readonly unlinkPendingMerge = output<Product>();
  /** Opens the product-centric supplier mapping drawer for this product — the Supplier cell's status
   * badge / "+ Add Supplier Mapping" action. */
  readonly mappingOpenRequested = output<Product>();
  readonly manageMarketingPage = output<Product>();
  /** Opens the "set as On-Delivery" capacity dialog — only offered for products with 0 or 1
   * variant (see productActionMenuItems); multi-variant products use the per-variant controls
   * in the variant manager instead. */
  readonly setChatDeliveryRequested = output<Product>();
  /** Same On-Delivery quick action, for one sub-product (variant) of a product. */
  readonly setVariantChatDeliveryRequested = output<{ product: Product; variant: ProductVariantDto }>();
  /** Switches every variant of a product to Manual or Supplier delivery (On-Delivery has its own dialog). */
  readonly setFulfillmentRequested = output<{ product: Product; mode: 'ManualOnly' | 'SupplierOnly' }>();
  /** Opens the "storefront badge" dialog for one product. */
  readonly badgeRequested = output<Product>();
  /** Opens "Add promo code" for one product. */
  readonly promoRequested = output<Product>();
  /** One internal category was ticked or unticked in the popover; applied right away, no Save step. */
  readonly collectionToggled = output<{ product: Product; collectionId: string; assigned: boolean }>();
  /** The star toggle next to the product name — a personal admin bookmark, unrelated to status. */
  readonly favoriteToggle = output<Product>();
  readonly fieldEdit = output<ProductFieldEdit>();
  /** Emitted after a product-level cost / member price edit was saved, so the list can reload. */
  readonly productPricesChanged = output<void>();
  readonly statusEdit = output<ProductStatusEdit>();
  /** Emitted after a category is created inline from the popover, so the parent facade can refresh its category list. */
  readonly categoryCreated = output<void>();
  /** Emitted after a collection is created inline from the popover, so the parent facade can refresh its collection list. */
  readonly collectionCreated = output<void>();

  protected readonly tableSelection = computed(() => {
    const selectedId = this.selectedProductId();
    if (!selectedId) {
      return null;
    }

    return this.products().find((product) => product.id === selectedId) ?? null;
  });

  protected statusLabel(status: ProductStatus): string {
    return this.translate.instant(`ADMIN.CATALOG_PAGE.STATUS_VALUES.${status}`);
  }
  protected readonly resolveImageUrl = resolveProductImageUrl;
  protected readonly failedImageIds = signal<ReadonlySet<string>>(new Set());
  protected readonly statusOptions = STATUS_EDIT_OPTIONS;

  private readonly columnsPopover = viewChild<Popover>('columnsPopover');

  protected toggleColumnsPopover(event: Event): void {
    this.columnsPopover()?.toggle(event);
  }

  protected onColumnVisibilityChange(id: ProductColumnId, visible: boolean): void {
    this.columns.setVisible(id, visible);
  }

  /** Per-row "show every category / internal category chip instead of the +N overflow badge"
   * toggle — purely a client-side view over data already loaded, independent of the category/
   * collection edit popovers below (which still open on a click anywhere else in the cell). */
  protected readonly expandedRowIds = signal<ReadonlySet<string>>(new Set());

  /** Per-product "show its variants inline" toggle — a separate concept from `expandedRowIds`
   * above (which only expands category/collection chip overflow). Variant lists are fetched
   * on first expand and cached here for the row's lifetime. */
  protected readonly expandedVariantIds = signal<ReadonlySet<string>>(new Set());
  protected readonly variantsByProductId = signal<ReadonlyMap<string, readonly ProductVariantDto[]>>(new Map());
  protected readonly variantsLoadingIds = signal<ReadonlySet<string>>(new Set());

  /** Inline rename of a variant's option-describing label (see `variantDisplayLabel`) — mirrors
   * the product name's dblclick-to-edit above, scoped to variant ids instead of product ids. */
  protected readonly editingVariantId = signal<string | null>(null);
  protected readonly priceFieldOptions: readonly { id: VariantPriceField; label: string }[] = [
    { id: 'sale', label: 'ADMIN.CATALOG_PAGE.COLUMNS.SALE' },
    { id: 'cost', label: 'ADMIN.CATALOG_PAGE.COLUMNS.COST' },
    { id: 'member', label: 'ADMIN.CATALOG_PAGE.COLUMNS.MEMBER' },
  ];

  /** Which of Sale / Cost / Member show as columns — driven by the unified "Columns" picker
   * (`columns`), not a dedicated mode of their own anymore. */
  /** Visible columns in the order the admin arranged them (see the Columns picker). */
  protected readonly orderedColumns = this.columns.orderedVisible;

  protected isPriceColumn(id: ProductColumnId): boolean {
    return id === 'salePrice' || id === 'costPrice' || id === 'memberPrice';
  }

  protected priceFieldOf(id: ProductColumnId): VariantPriceField {
    return id === 'costPrice' ? 'cost' : id === 'memberPrice' ? 'member' : 'sale';
  }

  /** The stock cell's delivery-type menu: On-Delivery / Manual / Supplier for the product's variants. */
  protected deliveryMenuItems(product: Product): MenuItem[] {
    return [
      {
        label: 'On-Delivery (support chat)',
        icon: 'pi pi-comments',
        command: () => this.setChatDeliveryRequested.emit(product),
      },
      {
        label: 'Manual (codes from stock)',
        icon: 'pi pi-key',
        command: () => this.setFulfillmentRequested.emit({ product, mode: 'ManualOnly' }),
      },
      {
        label: 'Supplier (automatic)',
        icon: 'pi pi-cloud-download',
        command: () => this.setFulfillmentRequested.emit({ product, mode: 'SupplierOnly' }),
      },
    ];
  }

  protected readonly visiblePriceFields = computed<readonly VariantPriceField[]>(() => {
    const fields: VariantPriceField[] = [];
    if (this.columns.isVisible('salePrice')) {
      fields.push('sale');
    }
    if (this.columns.isVisible('costPrice')) {
      fields.push('cost');
    }
    if (this.columns.isVisible('memberPrice')) {
      fields.push('member');
    }
    return fields;
  });

  /** Checkbox + product + actions are always rendered (3); everything else is however many
   * optional columns (including price fields) are currently visible. Keeps the empty-state and
   * variant-subrow "full width" rows spanning the actual rendered column count. */
  protected readonly tableColspan = computed(
    () =>
      3 +
      this.visiblePriceFields().length +
      PRODUCT_TOGGLEABLE_NON_PRICE_COLUMNS.filter((id) => this.columns.isVisible(id)).length,
  );
  protected readonly editingVariantPrice = signal<{ variantId: string; field: VariantPriceField } | null>(null);
  protected readonly variantPriceDraft = signal<number | null>(null);
  protected readonly editVariantDraftText = signal('');

  /** Variant ids checked in the expander's own selection column — separate from the outer table's
   * `bulkSelectedIds` (which is scoped to product ids), so a variant-level bulk activate/deactivate
   * here never interacts with the product-level bulk bar. */
  protected readonly selectedVariantIds = signal<ReadonlySet<string>>(new Set());

  /** The variant whose customer instructions are open in a dialog (the row's "Instructions" button). */
  protected readonly instructionsTarget = signal<{ productId: string; variant: ProductVariantDto } | null>(null);

  protected openVariantInstructions(productId: string, variant: ProductVariantDto, event: Event): void {
    event.stopPropagation();
    this.instructionsTarget.set({ productId, variant });
  }

  /** The store page of the product with this variant already chosen (opens in a new tab). */
  protected variantPreviewLink(productId: string, variant: ProductVariantDto): string {
    return `/products/${productId}?preview=1&variant=${variant.id}`;
  }

  protected readonly editingCell = signal<{ productId: string; field: EditableField } | null>(null);
  protected readonly editDraftText = signal('');
  protected readonly editDraftNumber = signal<number | null>(null);

  protected statusTone(status: ProductStatus): AdminStatusTone {
    switch (status) {
      case 'Active':
        return 'success';
      case 'Draft':
        return 'warning';
      case 'Inactive':
        return 'danger';
      case 'Archived':
        return 'neutral';
      default:
        return 'neutral';
    }
  }

  /** Variant status is a plain string on `ProductVariantDto` (not the `ProductStatus` union
   * `statusTone` above expects), but shares the same Draft/Active/Inactive/Archived values —
   * these two small helpers avoid an unsound cast just to reuse that switch. */
  protected variantStatusLabel(status: string): string {
    return status;
  }

  protected variantStatusTone(status: string): AdminStatusTone {
    switch (status) {
      case 'Active':
        return 'success';
      case 'Draft':
        return 'warning';
      case 'Inactive':
        return 'danger';
      case 'Archived':
        return 'neutral';
      default:
        return 'neutral';
    }
  }

  protected mappingStatusFor(productId: string): ProductSupplierMappingStatusDto | undefined {
    return this.mappingStatusByProductId().get(productId);
  }

  protected mappingStatusTone(status: ProductSupplierMappingStatusDto['status']): AdminStatusTone {
    switch (status) {
      case 'FullyMapped':
        return 'success';
      case 'PartiallyMapped':
        return 'info';
      case 'Unmapped':
        return 'warning';
      case 'SupplierUnavailable':
      case 'MappingError':
        return 'danger';
      default:
        return 'neutral';
    }
  }

  protected onLazyLoad(event: TableLazyLoadEvent): void {
    this.pageChange.emit(event);
  }

  protected onSelectionChange(product: Product | Product[] | null | undefined): void {
    if (!product || Array.isArray(product)) {
      return;
    }

    this.productSelect.emit(product.id);
  }

  /** "—" when unset, one price when min = max, otherwise "min – max". USD like the rest of the admin list. */
  protected tierRange(min: number | null | undefined, max: number | null | undefined): string {
    if (min == null || max == null) {
      return '—';
    }

    const format = (value: number) => `$${value.toFixed(2)}`;
    return min === max ? format(min) : `${format(min)} – ${format(max)}`;
  }

  /** `(sale − cost) / sale` as a percentage, over the same cost range `tierRange`/the Cost column
   * show — "—" when cost is unset or sale is 0. Purely a client-side computation over fields the
   * list response already carries; no backend support needed. */
  protected marginText(product: Product): string {
    const tiers = product.priceTiers;
    const costMin = tiers?.costMin;
    const costMax = tiers?.costMax;
    if (costMin == null || costMax == null || product.price <= 0) {
      return '—';
    }

    const marginFor = (cost: number) => ((product.price - cost) / product.price) * 100;
    // Lower cost ⇒ higher margin, so costMin/costMax map to the max/min of the margin range.
    const marginMax = marginFor(costMin);
    const marginMin = marginFor(costMax);
    const format = (value: number) => `${value.toFixed(0)}%`;
    return marginMin === marginMax ? format(marginMin) : `${format(marginMin)} – ${format(marginMax)}`;
  }

  /**
   * The same margin, worked out on the Elite (member) price: `(elite − cost) / elite` over the cost and Elite price ranges the
   * Cost and Elite price columns show. "—" when either is unset.
   */
  protected eliteMarginText(product: Product): string {
    const tiers = product.priceTiers;
    const costMin = tiers?.costMin;
    const costMax = tiers?.costMax;
    const eliteMin = tiers?.memberMin;
    const eliteMax = tiers?.memberMax;
    if (costMin == null || costMax == null || eliteMin == null || eliteMax == null || eliteMin <= 0) {
      return '—';
    }

    // Best case: the lowest cost against the highest Elite price; worst case the opposite.
    const best = ((eliteMax - costMin) / eliteMax) * 100;
    const worst = ((eliteMin - costMax) / eliteMin) * 100;
    const format = (value: number) => `${value.toFixed(0)}%`;
    return Math.round(best) === Math.round(worst) ? format(worst) : `${format(worst)} – ${format(best)}`;
  }

  /** One variant's margin on its sale price (`sale`) or its Elite price (`elite`): `(price − cost) / price`. */
  protected variantMarginText(product: Product, variant: ProductVariantDto, basis: 'sale' | 'elite'): string {
    const price = basis === 'elite' ? variant.memberPrice : (variant.priceOverride ?? product.price);
    const cost = variant.costPrice;
    if (price == null || cost == null || price <= 0) {
      return '—';
    }
    return `${(((price - cost) / price) * 100).toFixed(0)}%`;
  }

  /** The representative SKU (first variant by sort order) the backend provides — not a true
   * per-product SKU, since a multi-variant product has one SKU per variant. */
  protected skuText(product: Product): string {
    return product.representativeSku ?? '—';
  }

  protected isBulkSelected(productId: string): boolean {
    return this.selectAllMatchingActive() || this.bulkSelectedIds().has(productId);
  }

  protected onBulkCheckboxClick(product: Product, event: Event | undefined): void {
    const shiftKey = event instanceof MouseEvent && event.shiftKey;
    this.bulkToggle.emit({ productId: product.id, shiftKey });
  }

  protected onBulkToggleAllPage(): void {
    this.bulkToggleAllPage.emit(!this.allPageSelected());
  }

  protected isImageFailed(productId: string): boolean {
    return this.failedImageIds().has(productId);
  }

  protected onImageError(productId: string): void {
    this.failedImageIds.update((ids) => new Set(ids).add(productId));
  }

  protected categoryLabel(categoryId: string, fallback: string): string {
    return this.categoryOptions().find((option) => option.id === categoryId)?.label ?? fallback;
  }

  /** Every category id a product carries — primary first, then additional. */
  protected productCategoryIds(product: Product): readonly string[] {
    return product.categoryId
      ? [product.categoryId, ...(product.additionalCategoryIds ?? [])]
      : (product.additionalCategoryIds ?? []);
  }

  protected productCategoryLabels(product: Product): string[] {
    return this.productCategoryIds(product).map((id) =>
      this.categoryLabel(id, id === product.categoryId ? product.categoryName : id),
    );
  }

  protected collectionLabel(collectionId: string): string {
    return (
      this.collectionOptions().find((option) => option.id === collectionId)?.label ?? collectionId
    );
  }

  protected productCollectionLabels(product: Product): string[] {
    return (product.collectionIds ?? []).map((id) => this.collectionLabel(id));
  }

  protected isRowExpanded(productId: string): boolean {
    return this.expandedRowIds().has(productId);
  }

  protected toggleRowExpanded(productId: string, event: Event): void {
    event.stopPropagation();
    this.expandedRowIds.update((ids) => {
      const next = new Set(ids);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  }

  /** Only multi-variant products get an expand arrow — a simple 0/1-variant product has nothing
   * distinct to drill into (mirrors the same threshold the On-Delivery quick action uses). */
  /** Products whose "details" row (category, stock, prices...) is open — the phone-friendly home for everything the
   * table can't fit as a column. */
  protected readonly expandedDetailIds = signal<ReadonlySet<string>>(new Set());

  protected isDetailsOpen(productId: string): boolean {
    return this.expandedDetailIds().has(productId);
  }

  protected toggleDetails(product: Product, event: Event): void {
    event.stopPropagation();
    this.toggleDetailsFor(product);
  }

  private toggleDetailsFor(product: Product): void {
    this.expandedDetailIds.update((ids) => {
      const next = new Set(ids);
      if (!next.delete(product.id)) {
        next.add(product.id);
      }
      return next;
    });
  }

  /** One line describing how this product is stocked: codes, On-Delivery capacity, or nothing yet. */
  protected stockSummary(product: Product): string {
    const available = product.availableStock ?? 0;
    if (product.hasChatDeliveryVariant) {
      return `${available} available (On-Delivery: support chat)`;
    }
    return available > 0 ? `${available} in stock (instant codes)` : 'No stock yet';
  }

  protected hasExpandableVariants(product: Product): boolean {
    return (product.variantCount ?? 0) > 1;
  }

  protected isVariantsExpanded(productId: string): boolean {
    return this.expandedVariantIds().has(productId);
  }

  protected isVariantsLoading(productId: string): boolean {
    return this.variantsLoadingIds().has(productId);
  }

  protected variantsFor(productId: string): readonly ProductVariantDto[] {
    return this.variantsByProductId().get(productId) ?? [];
  }

  /** Strips the SKU prefix shared by every variant of this product (typically the product's own
   * id/code, e.g. "9EBEE706-") so the expander shows the option-describing tail ("US-5") instead
   * of the full internal SKU — purely a display concern, the real SKU is unchanged everywhere else. */
  protected variantDisplayLabel(productId: string, variant: ProductVariantDto): string {
    const prefix = this.commonSkuPrefix(productId).replace(/[-_]+$/, '');
    const stripped = prefix.length > 0 && variant.sku.startsWith(prefix) ? variant.sku.slice(prefix.length).replace(/^[-_]+/, '') : '';
    return stripped.length > 0 ? stripped : variant.sku;
  }

  private commonSkuPrefix(productId: string): string {
    const skus = this.variantsFor(productId).map((variant) => variant.sku);
    if (skus.length === 0) {
      return '';
    }

    let prefix = skus[0];
    for (const sku of skus.slice(1)) {
      while (prefix.length > 0 && !sku.startsWith(prefix)) {
        prefix = prefix.slice(0, -1);
      }
      if (prefix.length === 0) {
        break;
      }
    }

    return prefix;
  }

  protected toggleVariantsExpansion(product: Product, event: Event): void {
    event.stopPropagation();
    const productId = product.id;
    const alreadyExpanded = this.expandedVariantIds().has(productId);

    this.expandedVariantIds.update((ids) => {
      const next = new Set(ids);
      if (alreadyExpanded) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });

    if (!alreadyExpanded && !this.variantsByProductId().has(productId)) {
      void this.loadVariantsFor(productId);
    }
  }

  private async loadVariantsFor(productId: string): Promise<void> {
    this.variantsLoadingIds.update((ids) => new Set(ids).add(productId));
    try {
      const variants = await firstValueFrom(this.inventoryApi.getProductVariants(productId));
      this.variantsByProductId.update((current) => {
        const next = new Map(current);
        next.set(productId, variants);
        return next;
      });
    } catch {
      // Leave the row expanded with an empty list rather than surfacing a toast for a
      // read-only, low-stakes inline preview — the full variant manager (via Edit) is the
      // authoritative place to retry/diagnose.
    } finally {
      this.variantsLoadingIds.update((ids) => {
        const next = new Set(ids);
        next.delete(productId);
        return next;
      });
    }
  }

  /** Re-fetches a product's variants so the expanded rows reflect an edit made outside this component. */
  reloadVariants(productId: string): void {
    void this.loadVariantsFor(productId);
  }

  protected priceFieldLabel(field: VariantPriceField): string {
    const key = this.priceFieldOptions.find((option) => option.id === field)?.label;
    return key ? this.translate.instant(key) : field;
  }

  protected isEditingTier(productId: string, field: VariantPriceField): boolean {
    return field !== 'sale' && this.isEditing(productId, field);
  }

  protected startTierEdit(product: Product, field: VariantPriceField, event: Event): void {
    if (field !== 'sale') {
      this.startEdit(product, field, event);
    }
  }

  protected productTierText(product: Product, field: VariantPriceField): string {
    const tiers = product.priceTiers;
    return field === 'cost'
      ? this.tierRange(tiers?.costMin, tiers?.costMax)
      : this.tierRange(tiers?.memberMin, tiers?.memberMax);
  }

  protected isEditingVariantPrice(variantId: string, field: VariantPriceField): boolean {
    const editing = this.editingVariantPrice();
    return editing?.variantId === variantId && editing.field === field;
  }

  /** Cost / member are exactly what is stored (null = unset); sale shows what customers pay for this
   * variant before supplier pricing — its own override, else the product's base price. */
  protected variantPriceDisplay(variant: ProductVariantDto, product: Product, field: VariantPriceField): number | null {
    switch (field) {
      case 'cost':
        return variant.costPrice;
      case 'member':
        return variant.memberPrice;
      default:
        return variant.priceOverride ?? product.price;
    }
  }

  protected startEditVariantPrice(product: Product, variant: ProductVariantDto, field: VariantPriceField, event: Event): void {
    event.stopPropagation();
    this.variantPriceDraft.set(this.variantPriceDisplay(variant, product, field));
    this.editingVariantPrice.set({ variantId: variant.id, field });
  }

  protected cancelVariantPrice(): void {
    this.editingVariantPrice.set(null);
    this.variantPriceDraft.set(null);
  }

  /** Saves one of a variant's three prices straight from the list. Clearing cost / member unsets them;
   * clearing sale removes the variant's own price so it falls back to the product's base price. */
  protected async saveVariantPrice(product: Product, variant: ProductVariantDto): Promise<void> {
    const editing = this.editingVariantPrice();
    if (!editing || editing.variantId !== variant.id) {
      return;
    }

    const draft = this.variantPriceDraft();
    this.editingVariantPrice.set(null);
    this.variantPriceDraft.set(null);

    const value = draft !== null && draft >= 0 ? draft : null;
    const current = editing.field === 'sale' ? variant.priceOverride : this.variantPriceDisplay(variant, product, editing.field);
    const unchanged =
      editing.field === 'sale'
        ? (value ?? product.price) === (current ?? product.price)
        : value === current;
    if (unchanged) {
      return;
    }

    try {
      await firstValueFrom(
        this.inventoryApi.updateVariant(variant.id, {
          sku: variant.sku,
          planId: variant.planId,
          priceOverride: editing.field === 'sale' ? value : variant.priceOverride,
          comparePrice: variant.comparePrice,
          costPrice: editing.field === 'cost' ? value : variant.costPrice,
          memberPrice: editing.field === 'member' ? value : variant.memberPrice,
          sortOrder: variant.sortOrder,
          status: variant.status,
          isVisible: variant.isVisible,
          membershipPlanId: variant.membershipPlanId,
          lowStockThreshold: variant.lowStockThreshold,
          optionIds: variant.optionIds,
        }),
      );
      await this.loadVariantsFor(product.id);
    } catch (error) {
      this.messageService.add({
        severity: 'error',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.PRICE_UPDATE_FAILED'),
        detail: this.errorDetail(error),
        life: 6000,
      });
    }
  }

  protected isEditingVariantLabel(variantId: string): boolean {
    return this.editingVariantId() === variantId;
  }

  protected startEditVariantLabel(productId: string, variant: ProductVariantDto, event: Event): void {
    event.stopPropagation();
    this.editVariantDraftText.set(this.variantDisplayLabel(productId, variant));
    this.editingVariantId.set(variant.id);
  }

  protected cancelEditVariantLabel(): void {
    this.editingVariantId.set(null);
    this.editVariantDraftText.set('');
  }

  protected async saveEditVariantLabel(productId: string, variant: ProductVariantDto): Promise<void> {
    const newLabel = this.editVariantDraftText().trim();
    this.editingVariantId.set(null);

    if (!newLabel) {
      return;
    }

    const prefix = this.commonSkuPrefix(productId).replace(/[-_]+$/, '');
    const newSku = (prefix.length > 0 ? `${prefix}-${newLabel}` : newLabel).toUpperCase();

    if (newSku === variant.sku) {
      return;
    }

    try {
      await firstValueFrom(
        this.inventoryApi.updateVariant(variant.id, {
          sku: newSku,
          planId: variant.planId,
          priceOverride: variant.priceOverride,
          comparePrice: variant.comparePrice,
          costPrice: variant.costPrice,
          memberPrice: variant.memberPrice,
          sortOrder: variant.sortOrder,
          status: variant.status,
          isVisible: variant.isVisible,
          membershipPlanId: variant.membershipPlanId,
          lowStockThreshold: variant.lowStockThreshold,
          optionIds: variant.optionIds,
        }),
      );
      await this.loadVariantsFor(productId);
    } catch {
      this.messageService.add({
        severity: 'error',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.RENAME_VARIANT_FAILED'),
        detail: this.translate.instant('ADMIN.CATALOG_TOASTS.TRY_AGAIN'),
      });
    }
  }

  protected async toggleVariantStatus(productId: string, variant: ProductVariantDto): Promise<void> {
    try {
      if (variant.status === 'Active') {
        await firstValueFrom(this.inventoryApi.deactivateVariant(variant.id));
      } else {
        await firstValueFrom(this.inventoryApi.activateVariant(variant.id));
      }
      await this.loadVariantsFor(productId);
    } catch {
      this.messageService.add({
        severity: 'error',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.VARIANT_STATUS_FAILED'),
        detail: this.translate.instant('ADMIN.CATALOG_TOASTS.TRY_AGAIN'),
      });
    }
  }

  protected isVariantSelected(variantId: string): boolean {
    return this.selectedVariantIds().has(variantId);
  }

  protected toggleVariantSelection(variantId: string, checked: boolean): void {
    this.selectedVariantIds.update((ids) => {
      const next = new Set(ids);
      if (checked) {
        next.add(variantId);
      } else {
        next.delete(variantId);
      }
      return next;
    });
  }

  /** Scoped to this product's own currently-loaded variants — the selection set itself is global,
   * but only one product's panel is ever expanded/interacted with at a time in practice. */
  protected selectedVariantCountFor(productId: string): number {
    const selected = this.selectedVariantIds();
    return this.variantsFor(productId).filter((variant) => selected.has(variant.id)).length;
  }

  protected clearVariantSelection(productId: string): void {
    const idsForProduct = new Set(this.variantsFor(productId).map((variant) => variant.id));
    this.selectedVariantIds.update((ids) => new Set([...ids].filter((id) => !idsForProduct.has(id))));
  }

  protected async bulkSetVariantStatus(productId: string, status: 'Active' | 'Inactive'): Promise<void> {
    const selected = this.selectedVariantIds();
    const targetVariantIds = this.variantsFor(productId)
      .filter((variant) => selected.has(variant.id))
      .map((variant) => variant.id);

    if (targetVariantIds.length === 0) {
      return;
    }

    try {
      await Promise.all(
        targetVariantIds.map((variantId) =>
          firstValueFrom(
            status === 'Active' ? this.inventoryApi.activateVariant(variantId) : this.inventoryApi.deactivateVariant(variantId),
          ),
        ),
      );
      this.clearVariantSelection(productId);
      await this.loadVariantsFor(productId);
    } catch {
      this.messageService.add({
        severity: 'error',
        summary: this.translate.instant('ADMIN.CATALOG_TOASTS.VARIANTS_STATUS_FAILED'),
        detail: this.translate.instant('ADMIN.CATALOG_TOASTS.TRY_AGAIN'),
      });
    }
  }

  protected onStockClick(product: Product, event: Event): void {
    event.stopPropagation();
    this.manageStock.emit(product);
  }

  protected onVariantStockClick(product: Product, variantId: string, event: Event): void {
    event.stopPropagation();
    this.manageVariantStock.emit({ product, variantId });
  }

  protected isEditing(productId: string, field: EditableField): boolean {
    const cell = this.editingCell();
    return !!cell && cell.productId === productId && cell.field === field;
  }

  protected startEdit(product: Product, field: EditableField, event: Event): void {
    event.stopPropagation();

    if (this.actionLoading()) {
      return;
    }

    if (field === 'cost' || field === 'member') {
      if ((product.variantCount ?? 0) === 0) {
        this.messageService.add({
          severity: 'info',
          summary: this.translate.instant('ADMIN.CATALOG_TOASTS.ADD_VARIANT_FIRST'),
          detail: this.translate.instant('ADMIN.CATALOG_TOASTS.TIER_PRICES_ON_VARIANTS'),
          life: 3500,
        });
        return;
      }

      const tiers = product.priceTiers;
      const min = field === 'cost' ? tiers?.costMin : tiers?.memberMin;
      const max = field === 'cost' ? tiers?.costMax : tiers?.memberMax;
      // One common value pre-fills; mixed values start empty so nothing is overwritten by accident.
      this.editDraftNumber.set(min != null && min === max ? min : null);
    } else if (field === 'name') {
      this.editDraftText.set(product.nameEn);
    } else {
      this.editDraftNumber.set(product.price);
    }

    this.editingCell.set({ productId: product.id, field });
  }

  protected cancelEdit(): void {
    this.editingCell.set(null);
  }

  private longPressTimer: ReturnType<typeof setTimeout> | null = null;

  /** Mobile fallback for dblclick — touch-and-hold enters edit mode. */
  protected onNameTouchStart(product: Product, event: Event): void {
    this.clearLongPressTimer();
    this.longPressTimer = setTimeout(() => this.startEdit(product, 'name', event), 500);
  }

  protected onNameTouchEnd(): void {
    this.clearLongPressTimer();
  }

  private clearLongPressTimer(): void {
    if (this.longPressTimer) {
      clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
  }

  protected saveEdit(product: Product): void {
    const cell = this.editingCell();
    if (!cell || cell.productId !== product.id) {
      return;
    }

    this.editingCell.set(null);

    if (cell.field === 'name') {
      const value = this.editDraftText().trim();
      if (value && value !== product.nameEn) {
        this.fieldEdit.emit({ product, nameEn: value });
      }
      return;
    }

    if (cell.field === 'cost' || cell.field === 'member') {
      void this.saveTier(product, cell.field, this.editDraftNumber());
      return;
    }

    const value = this.editDraftNumber();
    if (value !== null && value !== product.price) {
      this.fieldEdit.emit({ product, price: value });
    }
  }

  private errorDetail(error: unknown): string {
    return error instanceof ApiError && error.message ? error.message : 'Please try again.';
  }

  /** Applies a cost / member price to every variant of the product (clearing the field unsets it everywhere). */
  private async saveTier(product: Product, field: 'cost' | 'member', value: number | null): Promise<void> {
    const tiers = product.priceTiers;
    const min = field === 'cost' ? tiers?.costMin : tiers?.memberMin;
    const max = field === 'cost' ? tiers?.costMax : tiers?.memberMax;

    if ((min ?? null) === (max ?? null) && (min ?? null) === value) {
      return;
    }

    const variantCount = product.variantCount ?? 0;
    const mixed = min != null && max != null && min !== max;
    if (variantCount > 1 && (mixed || value === null) && min != null) {
      const label = field === 'cost' ? 'cost' : 'member';
      const message = value === null
        ? `Clear the ${label} price on all ${variantCount} variants of “${product.nameEn}”?`
        : `Set the ${label} price to $${value.toFixed(2)} on all ${variantCount} variants of “${product.nameEn}”? They currently differ.`;
      if (!confirm(message)) {
        return;
      }
    }

    try {
      const changed = await firstValueFrom(this.inventoryApi.setProductVariantPrices(product.id, field, value));
      this.messageService.add({
        severity: 'success',
        summary: this.translate.instant(field === 'cost' ? 'ADMIN.CATALOG_TOASTS.PRICE_UPDATED_COST' : 'ADMIN.CATALOG_TOASTS.PRICE_UPDATED_MEMBER'),
        detail: changed > 1 ? this.translate.instant('ADMIN.CATALOG_TOASTS.APPLIED_TO_VARIANTS', { p0: changed }) : undefined,
        life: 2500,
      });
      this.productPricesChanged.emit();
    } catch (error) {
      this.messageService.add({ severity: 'error', summary: this.translate.instant('ADMIN.CATALOG_TOASTS.THE_PRICE_UPDATE_FAILED'), detail: this.errorDetail(error), life: 6000 });
    }
  }

  protected onStatusEditChange(product: Product, status: ProductStatus): void {
    if (!this.actionLoading() && status !== product.status) {
      this.statusEdit.emit({ product, status });
    }
  }

  protected productActionMenuItems(product: Product): MenuItem[] {
    const t = (key: string) => this.translate.instant(key);

    if (product.pendingMergeIntoProductId) {
      return [
        {
          label: t('ADMIN.CATALOG_PAGE.PENDING_MERGE.PROMOTE_ACTION'),
          icon: 'pi pi-sitemap',
          command: () => this.promoteToVariant.emit(product),
        },
        {
          label: t('ADMIN.CATALOG_PAGE.PENDING_MERGE.UNLINK_ACTION'),
          icon: 'pi pi-link-slash',
          command: () => this.unlinkPendingMerge.emit(product),
        },
      ];
    }

    const items: MenuItem[] = [];

    // On a phone the pinned name and actions have to stay slim, so Edit, the details toggle and the favorite star live
    // in this menu instead of next to the name.
    if (this.isMobile()) {
      if (this.permissionService.hasPermission(this.permissions.Catalog.Products.Edit)) {
        items.push({
          label: t('ADMIN.CATALOG_PAGE.ACTIONS.EDIT'),
          icon: 'pi pi-pencil',
          command: () => void this.router.navigate(['/admin/products', product.id, 'edit']),
        });
      }

      items.push({
        label: t(this.isDetailsOpen(product.id) ? 'ADMIN.CATALOG_PAGE.ACTIONS.HIDE_DETAILS' : 'ADMIN.CATALOG_PAGE.ACTIONS.SHOW_DETAILS'),
        icon: this.isDetailsOpen(product.id) ? 'pi pi-angle-up' : 'pi pi-angle-down',
        command: () => this.toggleDetailsFor(product),
      });
      items.push({
        label: t(product.isFavorite ? 'ADMIN.CATALOG_PAGE.ACTIONS.REMOVE_FAVORITE' : 'ADMIN.CATALOG_PAGE.ACTIONS.ADD_FAVORITE'),
        icon: product.isFavorite ? 'pi pi-star-fill' : 'pi pi-star',
        command: () => this.favoriteToggle.emit(product),
      });
    }

    items.push({
      label: t('ADMIN.CATALOG_PAGE.ACTIONS.PREVIEW'),
      icon: 'pi pi-external-link',
      command: () => this.previewProduct.emit(product),
    });

    if (this.permissionService.hasPermission(this.permissions.Catalog.Products.Create)) {
      items.push({
        label: t('ADMIN.CATALOG_PAGE.ACTIONS.DUPLICATE'),
        icon: 'pi pi-copy',
        command: () => this.duplicateProduct.emit(product),
      });
    }

    if (
      this.permissionService.hasPermission(this.permissions.Catalog.Inventory.Create) &&
      (product.variantCount ?? 0) <= 1
    ) {
      items.push({
        label: t(product.hasChatDeliveryVariant ? 'ADMIN.CATALOG_PAGE.ACTIONS.DELIVERY_TYPE' : 'ADMIN.CATALOG_PAGE.ACTIONS.SET_DELIVERY'),
        icon: 'pi pi-comments',
        command: () => this.setChatDeliveryRequested.emit(product),
      });
    }

    if (
      this.permissionService.hasPermission(this.permissions.Catalog.Products.Edit) &&
      product.status === 'Archived'
    ) {
      items.push({
        label: t('ADMIN.CATALOG_PAGE.ACTIONS.UNARCHIVE'),
        icon: 'pi pi-replay',
        command: () => this.unarchiveProduct.emit(product),
      });
    }

    if (
      this.permissionService.hasPermission(this.permissions.Catalog.Products.Edit) &&
      product.status !== 'Archived'
    ) {
      items.push({
        label: t('ADMIN.CATALOG_PAGE.ACTIONS.ARCHIVE'),
        icon: 'pi pi-inbox',
        command: () => this.archiveProduct.emit(product),
      });
    }

    if (this.permissionService.hasPermission(this.permissions.Promotions.Edit)) {
      items.push({
        label: t('ADMIN.CATALOG_PAGE.PROMO.ADD_PROMO'),
        icon: 'pi pi-percentage',
        command: () => this.promoRequested.emit(product),
      });
    }

    if (this.permissionService.hasPermission(this.permissions.Catalog.Products.Edit)) {
      items.push({
        label: t('ADMIN.CATALOG_PAGE.BULK.SET_BADGE'),
        icon: 'pi pi-tag',
        command: () => this.badgeRequested.emit(product),
      });
      items.push({
        label: t('ADMIN.CATALOG_PAGE.ACTIONS.MARKETING_PAGE'),
        icon: 'pi pi-megaphone',
        command: () => this.manageMarketingPage.emit(product),
      });
    }

    if (this.permissionService.hasPermission(this.permissions.Catalog.Products.Delete)) {
      items.push({
        label: t('ADMIN.CATALOG_PAGE.ACTIONS.DELETE'),
        icon: 'pi pi-trash',
        command: () => this.deleteProduct.emit(product),
      });
    }

    return items;
  }

  /** Where the name-width slider starts when the admin has not picked a width (matches the stylesheet caps). */
  protected defaultNameWidthRem(): number {
    return this.isMobile() ? 7 : 16;
  }

  protected readonly newViewName = signal('');

  protected onSaveView(): void {
    if (this.columns.saveCurrentAsPreset(this.newViewName())) {
      this.newViewName.set('');
    }
  }

  protected onNameWidthInput(event: Event): void {
    this.columns.setNameWidth(Number((event.target as HTMLInputElement).value));
  }

  protected onActionsCellClick(event: Event): void {
    event.stopPropagation();
  }

  // --- Category popover (chips + searchable checklist) ---

  private readonly categoryPopoverProductState = signal<Product | null>(null);
  private readonly categoryDraftIdsState = signal<readonly string[]>([]);
  protected readonly categorySearchTerm = signal('');
  protected readonly categorySaveError = signal<string | null>(null);

  private readonly newlyCreatedCategoryState = signal<CategoryOption | null>(null);
  protected readonly categoryDialogOpen = signal(false);
  protected readonly categoryCreating = signal(false);
  protected readonly categoryCreateError = signal<string | null>(null);
  protected readonly categoryFormResetToken = signal(0);

  private readonly categoryPopover = viewChild<Popover>('categoryPopover');

  /** categoryOptions() plus an optimistic entry for a just-created category, selectable before the parent's refetch lands. */
  protected readonly categoryPopoverOptions = computed(() => {
    const base = this.categoryOptions();
    const created = this.newlyCreatedCategoryState();

    if (!created || base.some((option) => option.id === created.id)) {
      return base;
    }

    return [...base, created];
  });

  protected readonly filteredCategoryPopoverOptions = computed(() => {
    const term = this.categorySearchTerm().trim().toLowerCase();
    const options = this.categoryPopoverOptions();

    if (!term) {
      return options;
    }

    return options.filter((option) => option.label.toLowerCase().includes(term));
  });

  protected isCategoryPopoverOpenFor(productId: string): boolean {
    return this.categoryPopoverProductState()?.id === productId;
  }

  protected isCategoryDraftChecked(categoryId: string): boolean {
    return this.categoryDraftIdsState().includes(categoryId);
  }

  protected openCategoryPopover(product: Product, event: Event): void {
    event.stopPropagation();

    if (this.actionLoading()) {
      return;
    }

    const popover = this.categoryPopover();
    if (!popover) {
      return;
    }

    const alreadyOpenForThisRow = this.categoryPopoverProductState()?.id === product.id;
    this.categoryPopoverProductState.set(product);
    this.categoryDraftIdsState.set(this.productCategoryIds(product));
    this.categorySearchTerm.set('');
    this.categorySaveError.set(null);

    if (alreadyOpenForThisRow) {
      popover.toggle(event);
    } else {
      popover.show(event, event.currentTarget);
    }
  }

  protected toggleCategoryDraft(categoryId: string, checked: boolean): void {
    this.categoryDraftIdsState.update((ids) =>
      checked ? [...ids, categoryId] : ids.filter((id) => id !== categoryId),
    );
    this.categorySaveError.set(null);
  }

  protected cancelCategoryPopover(): void {
    this.categorySaveError.set(null);
    this.categoryPopover()?.hide();
  }

  protected saveCategoryPopover(): void {
    if (this.actionLoading()) {
      return;
    }

    const product = this.categoryPopoverProductState();
    if (!product) {
      return;
    }

    const selectedIds = this.categoryDraftIdsState();
    if (selectedIds.length === 0) {
      this.categorySaveError.set('Select at least one category.');
      return;
    }

    // Keep the current primary if it's still checked; otherwise promote the first checked
    // category — mirrors the "first pick becomes primary" rule used in the full product editor.
    const primary = selectedIds.includes(product.categoryId) ? product.categoryId : selectedIds[0];
    const additional = selectedIds.filter((id) => id !== primary);

    this.categorySaveError.set(null);
    this.fieldEdit.emit({ product, categoryId: primary, additionalCategoryIds: additional });
    this.categoryPopover()?.hide();
  }

  protected openCategoryCreateDialog(): void {
    this.categoryCreateError.set(null);
    this.categoryFormResetToken.update((value) => value + 1);
    this.categoryDialogOpen.set(true);
  }

  protected closeCategoryCreateDialog(): void {
    this.categoryDialogOpen.set(false);
    this.categoryCreateError.set(null);
  }

  protected onCategoryCreateDialogVisibleChange(visible: boolean): void {
    if (!visible) {
      this.closeCategoryCreateDialog();
    }
  }

  protected async onCategorySubmitted(request: CreateCategoryRequest): Promise<void> {
    this.categoryCreating.set(true);
    this.categoryCreateError.set(null);

    try {
      const id = await createCategoryWithHierarchy(this.categoryApi, request);
      this.newlyCreatedCategoryState.set({
        id,
        label: request.nameEn,
        parentId: request.parentId ?? null,
      });
      this.categoryDraftIdsState.update((ids) => (ids.includes(id) ? ids : [...ids, id]));
      this.categoryDialogOpen.set(false);
      this.categoryCreated.emit();
    } catch (error) {
      this.categoryCreateError.set(this.toErrorMessage(error, 'Failed to create category.'));
    } finally {
      this.categoryCreating.set(false);
    }
  }

  private toErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof ApiError) {
      if (error.status === 401 || error.status === 403) {
        return 'You do not have permission to manage categories. Sign in with an admin account (admin@hambox.local in development).';
      }

      return error.message;
    }

    return fallback;
  }

  // --- Collections popover (chips + searchable checklist) ---
  // Mirrors the category popover above exactly, minus the "primary category" concept —
  // collections are flat tags, so there's no star button and an empty selection is valid.

  private readonly collectionPopoverProductState = signal<Product | null>(null);
  private readonly collectionDraftIdsState = signal<readonly string[]>([]);
  protected readonly collectionSearchTerm = signal('');
  protected readonly collectionSaveError = signal<string | null>(null);

  private readonly newlyCreatedCollectionState = signal<CollectionOption | null>(null);
  protected readonly collectionDialogOpen = signal(false);
  protected readonly collectionCreating = signal(false);
  protected readonly collectionCreateError = signal<string | null>(null);
  protected readonly collectionFormResetToken = signal(0);

  private readonly collectionPopover = viewChild<Popover>('collectionPopover');

  protected readonly collectionPopoverOptions = computed(() => {
    const base = this.collectionOptions();
    const created = this.newlyCreatedCollectionState();

    if (!created || base.some((option) => option.id === created.id)) {
      return base;
    }

    return [...base, created];
  });

  protected readonly filteredCollectionPopoverOptions = computed(() => {
    const term = this.collectionSearchTerm().trim().toLowerCase();
    const options = this.collectionPopoverOptions();

    if (!term) {
      return options;
    }

    return options.filter((option) => option.label.toLowerCase().includes(term));
  });

  protected isCollectionPopoverOpenFor(productId: string): boolean {
    return this.collectionPopoverProductState()?.id === productId;
  }

  protected isCollectionDraftChecked(collectionId: string): boolean {
    return this.collectionDraftIdsState().includes(collectionId);
  }

  protected openCollectionPopover(product: Product, event: Event): void {
    event.stopPropagation();

    if (this.actionLoading()) {
      return;
    }

    const popover = this.collectionPopover();
    if (!popover) {
      return;
    }

    const alreadyOpenForThisRow = this.collectionPopoverProductState()?.id === product.id;
    this.collectionPopoverProductState.set(product);
    this.collectionDraftIdsState.set(product.collectionIds ?? []);
    this.collectionSearchTerm.set('');
    this.collectionSaveError.set(null);

    if (alreadyOpenForThisRow) {
      popover.toggle(event);
    } else {
      popover.show(event, event.currentTarget);
    }
  }

  /** Internal categories are admin-only tags, so a tick is applied immediately (no Save / Cancel). */
  protected toggleCollectionDraft(collectionId: string, checked: boolean): void {
    const product = this.collectionPopoverProductState();
    if (!product || this.collectionDraftIdsState().includes(collectionId) === checked) {
      return;
    }

    this.collectionDraftIdsState.update((ids) =>
      checked ? [...ids, collectionId] : ids.filter((id) => id !== collectionId),
    );
    this.collectionToggled.emit({ product, collectionId, assigned: checked });
  }

  protected cancelCollectionPopover(): void {
    this.collectionSaveError.set(null);
    this.collectionPopover()?.hide();
  }

  protected saveCollectionPopover(): void {
    if (this.actionLoading()) {
      return;
    }

    const product = this.collectionPopoverProductState();
    if (!product) {
      return;
    }

    this.collectionSaveError.set(null);
    this.fieldEdit.emit({ product, collectionIds: this.collectionDraftIdsState() });
    this.collectionPopover()?.hide();
  }

  protected openCollectionCreateDialog(): void {
    this.collectionCreateError.set(null);
    this.collectionFormResetToken.update((value) => value + 1);
    this.collectionDialogOpen.set(true);
  }

  protected closeCollectionCreateDialog(): void {
    this.collectionDialogOpen.set(false);
    this.collectionCreateError.set(null);
  }

  protected onCollectionCreateDialogVisibleChange(visible: boolean): void {
    if (!visible) {
      this.closeCollectionCreateDialog();
    }
  }

  protected async onCollectionSubmitted(request: CreateCollectionRequest): Promise<void> {
    this.collectionCreating.set(true);
    this.collectionCreateError.set(null);

    try {
      const id = await firstValueFrom(this.collectionApi.createCollection(request));
      this.newlyCreatedCollectionState.set({
        id,
        label: request.name,
        parentId: request.parentId ?? null,
      });
      this.toggleCollectionDraft(id, true);
      this.collectionDialogOpen.set(false);
      this.collectionCreated.emit();
    } catch (error) {
      this.collectionCreateError.set(this.toErrorMessage(error, 'Failed to create internal category.'));
    } finally {
      this.collectionCreating.set(false);
    }
  }
}
