import { computed, inject, Injectable, signal } from '@angular/core';

import { CurrencyService } from '../../../core/currency/currency.service';
import { resolveLocalizedText } from '../../../core/i18n/localized-text.util';
import { TranslationService } from '../../../core/i18n/translation.service';
import { ApiError } from '../../../core/models/api-error.model';
import { ALL_SECTIONS } from '../../../shared/utils/storefront-nav.utils';
import { Product, ProductSortBy, StorefrontFilterPanel, StorefrontFilterQuery } from '../../catalog/models/product.model';
import { StoreCategoryNode, StoreCategoryPill, StoreProduct, StoreSortOption } from '../models/product';
import { mapFacetGroups } from '../utils/storefront-filter.util';
import { applyStorefrontEnrichment } from '../utils/storefront-product-enrichment.util';
import { mapProductToStoreProduct } from '../utils/storefront-product.mapper';
import {
  activePins,
  categoryChain,
  countSelected,
  EMPTY_SELECTION,
  sameSelection,
  StorefrontSelection,
  toggleCategory,
  toggleValue,
} from '../utils/storefront-selection.util';
import { ProductMarketingPageAvailabilityService } from './product-marketing-page-availability.service';
import { Products } from './products';
import { StorefrontProductEnrichmentService } from './storefront-product-enrichment.service';
import { STOREFRONT_SORT_OPTIONS } from './storefront-products-data';

const DEFAULT_PAGE_SIZE = 24;

/** One choice shown above the products, and what is left once it is removed. */
export interface StorefrontAppliedFilterChip {
  readonly id: string;
  /** The text itself, or the key of a text with its <c>value</c>. */
  readonly label?: string;
  readonly labelKey?: string;
  readonly value?: string;
  readonly without: StorefrontSelection;
}

/** The query for what is chosen, without the paging and the order. */
export function toFilterQuery(selection: StorefrontSelection): StorefrontFilterQuery {
  return {
    searchTerm: selection.searchTerm,
    categoryIds: selection.categoryIds,
    attributes: selection.attributes,
    pinned: activePins(selection),
    minPrice: selection.minPrice ?? undefined,
    maxPrice: selection.maxPrice ?? undefined,
    inStockOnly: selection.inStockOnly,
    section: selection.section === ALL_SECTIONS ? undefined : selection.section,
  };
}

/**
 * The store's product list and filter panel. There is one selection; the list and the panel are both read from the server for it.
 * On a phone the panel works on a copy (the draft) until the customer asks to see the results.
 */
@Injectable()
export class ProductsFacade {
  private readonly productsService = inject(Products);
  private readonly enrichment = inject(StorefrontProductEnrichmentService);
  private readonly marketingAvailability = inject(ProductMarketingPageAvailabilityService);
  private readonly translation = inject(TranslationService);
  private readonly currency = inject(CurrencyService);

  private readonly selectionState = signal<StorefrontSelection>(EMPTY_SELECTION);
  private readonly draftState = signal<StorefrontSelection | null>(null);
  private readonly panelState = signal<StorefrontFilterPanel | null>(null);
  private readonly draftPanelState = signal<StorefrontFilterPanel | null>(null);
  private readonly panelFailedState = signal(false);
  private readonly panelLoadingState = signal(false);
  private readonly productsState = signal<readonly Product[]>([]);
  private readonly loadingState = signal(false);
  private readonly errorState = signal<string | null>(null);
  private readonly pageNumberState = signal(1);
  private readonly pageSizeState = signal(DEFAULT_PAGE_SIZE);
  private readonly totalCountState = signal(0);
  private readonly categoryNodesState = signal<readonly StoreCategoryNode[]>([]);

  // Only the answer to the latest question counts; a slow earlier one is ignored.
  private latestList = 0;
  private latestPanel = 0;

  readonly selection = this.selectionState.asReadonly();
  /** What the panel shows as chosen: the draft while the phone panel is open, else what the page shows. */
  readonly panelSelection = computed(() => this.draftState() ?? this.selectionState());
  readonly isDrafting = computed(() => this.draftState() !== null);
  readonly panelLoading = this.panelLoadingState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly sortOptions = signal<readonly StoreSortOption[]>(STOREFRONT_SORT_OPTIONS).asReadonly();
  readonly totalCount = this.totalCountState.asReadonly();
  readonly pageNumber = this.pageNumberState.asReadonly();
  readonly pageSize = this.pageSizeState.asReadonly();
  readonly categoryNodes = this.categoryNodesState.asReadonly();

  readonly panel = computed(() => (this.draftState() ? this.draftPanelState() : null) ?? this.panelState());
  readonly filterGroups = computed(() => mapFacetGroups(this.panel()?.groups ?? [], this.translation.language()));
  /** The products the panel's choices give: on a phone, what "show results" is about to show. */
  readonly panelResultCount = computed(() => this.panel()?.resultCount ?? null);

  private readonly nodeById = computed(() => new Map(this.categoryNodesState().map((node) => [node.id, node])));

  /** The categories with something on sale, plus any that is chosen. If the counts cannot be had, all of them. */
  readonly categoryPills = computed<readonly StoreCategoryPill[]>(() => {
    const language = this.translation.language();
    const chosen = this.selectionState().categoryIds;
    const onSale = this.panelState() ? new Set(this.panelState()!.categories.map((c) => c.id)) : null;
    return this.categoryNodesState()
      .filter((node) => (onSale ? onSale.has(node.id) : this.panelFailedState()) || chosen.includes(node.id))
      .map((node) => ({ id: node.id, label: resolveLocalizedText(node.nameEn, node.nameAr, language), imageUrl: node.imageUrl }));
  });

  readonly items = computed(() => {
    const language = this.translation.language();
    const configurations = this.enrichment.configurations();
    const marketingAvailable = this.marketingAvailability.available();
    const products = this.productsState().map((product, index) => ({
      ...applyStorefrontEnrichment(mapProductToStoreProduct(product, language, index), configurations[product.id], product.matchingVariantIds),
      hasMarketingPage: marketingAvailable.has(product.id),
    }));
    return this.sortPage(products);
  });

  readonly isEmpty = computed(() => !this.loading() && this.productsState().length === 0);
  readonly selectedCount = computed(() => countSelected(this.selectionState()));

  readonly chips = computed<readonly StorefrontAppliedFilterChip[]>(() => {
    const selection = this.selectionState();
    const language = this.translation.language();
    const byId = this.nodeById();
    const name = (node: StoreCategoryNode) => resolveLocalizedText(node.nameEn, node.nameAr, language);
    const groups = mapFacetGroups(this.panelState()?.groups ?? [], language);
    const money = (usd: number) => this.currency.format(usd, '1.0-2');

    const chips: StorefrontAppliedFilterChip[] = [];
    for (const id of selection.categoryIds) {
      const [node, parent] = categoryChain(id, byId);
      if (node) {
        const label = parent && !name(node).includes(name(parent)) ? `${name(parent)}: ${name(node)}` : name(node);
        chips.push({ id: `category:${id}`, label, without: { ...selection, categoryIds: toggleCategory(selection.categoryIds, id, byId) } });
      }
    }

    if (selection.minPrice !== null) {
      chips.push({ id: 'price-min', labelKey: 'PRODUCTS.FILTERS.CHIP_MIN', value: money(selection.minPrice), without: { ...selection, minPrice: null } });
    }

    if (selection.maxPrice !== null) {
      chips.push({ id: 'price-max', labelKey: 'PRODUCTS.FILTERS.CHIP_MAX', value: money(selection.maxPrice), without: { ...selection, maxPrice: null } });
    }

    if (selection.inStockOnly) {
      chips.push({ id: 'stock', labelKey: 'PRODUCTS.FILTERS.IN_STOCK_ONLY', without: { ...selection, inStockOnly: false } });
    }

    for (const [key, values] of Object.entries(selection.attributes)) {
      const group = groups.find((g) => g.id === key);
      if (!group && this.panelLoadingState()) {
        continue; // its name is on the way; until then it would read "brand: microsoft"
      }

      for (const value of values) {
        const label = `${group?.label ?? key}: ${group?.options.find((o) => o.id === value)?.label ?? value}`;
        chips.push({ id: `${key}:${value}`, label, without: toggleValue(selection, key, value, true) });
      }
    }

    return chips;
  });

  async loadCategories(): Promise<void> {
    try {
      this.categoryNodesState.set(await this.productsService.getCategoryNodes());
    } catch {
      this.categoryNodesState.set([]);
    }

    if (this.latestList > 0) {
      await this.apply(this.selectionState());
    }
  }

  /**
   * Shows this selection. Once the panel is known, choices that do not exist here are gone from {@link selection},
   * so the caller can put the address right.
   */
  async apply(asked: StorefrontSelection): Promise<void> {
    this.draftState.set(null);
    // A category that was hidden or deleted since the link was made is not a choice any more.
    const known = this.nodeById();
    const selection = known.size ? { ...asked, categoryIds: asked.categoryIds.filter((id) => known.has(id)) } : asked;
    const previous = this.selectionState();
    const isFirst = this.latestList === 0;
    if (!isFirst && sameSelection(previous, selection)) {
      return;
    }

    this.selectionState.set(selection);
    this.pageNumberState.set(1);
    const onlySorted = !isFirst && this.panelState() !== null && sameSelection({ ...previous, sort: selection.sort }, selection);
    await Promise.all([this.loadProducts(), onlySorted ? null : this.loadPanel()]);
  }

  /** The phone panel opens on a copy of what the page shows. */
  startDraft(): void {
    this.draftPanelState.set(null);
    this.draftState.set(this.selectionState());
  }

  /** Changes the copy: the panel's numbers follow, the page behind does not. */
  async changeDraft(selection: StorefrontSelection): Promise<void> {
    this.draftState.set(selection);
    await this.loadPanel();
  }

  discardDraft(): void {
    if (this.draftState()) {
      this.draftState.set(null);
      this.latestPanel += 1;
      this.panelLoadingState.set(false);
    }
  }

  async goToPage(page: number, pageSize = this.pageSizeState()): Promise<void> {
    if (page === this.pageNumberState() && pageSize === this.pageSizeState()) {
      return;
    }

    this.pageNumberState.set(pageSize === this.pageSizeState() ? Math.max(1, page) : 1);
    this.pageSizeState.set(pageSize);
    await this.loadProducts();
  }

  async retry(): Promise<void> {
    await Promise.all([this.loadProducts(), this.loadPanel()]);
  }

  private async loadProducts(): Promise<void> {
    const request = ++this.latestList;
    const selection = this.selectionState();
    this.loadingState.set(true);
    this.errorState.set(null);
    try {
      const result = await this.productsService.getActiveProducts({
        ...toFilterQuery(selection),
        pageNumber: this.pageNumberState(),
        pageSize: this.pageSizeState(),
        sortBy: sortToApi(selection.sort),
      });
      if (request !== this.latestList) {
        return;
      }

      const items = result.items ?? [];
      this.productsState.set(items);
      this.totalCountState.set(result.totalCount ?? 0);
      this.loadingState.set(false);
      void this.enrichment.ensureLoaded(items.map((product) => product.id));
      void this.marketingAvailability.ensureLoaded(items.map((product) => product.id));
    } catch (error) {
      if (request === this.latestList) {
        this.productsState.set([]);
        this.totalCountState.set(0);
        this.errorState.set(error instanceof ApiError ? error.message : '');
        this.loadingState.set(false);
      }
    }
  }

  private async loadPanel(): Promise<void> {
    const request = ++this.latestPanel;
    const drafting = this.draftState() !== null;
    const target = drafting ? this.draftState : this.selectionState;
    const selection = this.panelSelection();
    this.panelLoadingState.set(true);
    try {
      const panel = await this.productsService.getFilterPanel(toFilterQuery(selection));
      if (request !== this.latestPanel) {
        return;
      }

      (drafting ? this.draftPanelState : this.panelState).set(panel);
      this.panelFailedState.set(false);
      const settled = { ...selection, attributes: panel.appliedAttributes };
      if (!sameSelection(settled, selection)) {
        target.set(settled);
      }
    } catch {
      // The panel keeps its last numbers, and nothing the customer picked is lost.
      if (request === this.latestPanel) {
        this.panelFailedState.set(true);
        if (drafting) {
          this.draftPanelState.set(null);
        }
      }
    } finally {
      if (request === this.latestPanel) {
        this.panelLoadingState.set(false);
      }
    }
  }

  /** The server sorts; this only settles a page once the prices and ratings loaded after it are known. */
  private sortPage(products: readonly StoreProduct[]): readonly StoreProduct[] {
    const by: Record<string, (left: StoreProduct, right: StoreProduct) => number> = {
      alphabetical: (left, right) => left.title.localeCompare(right.title),
      'rating-desc': (left, right) => (right.rating ?? 0) - (left.rating ?? 0),
      'price-asc': (left, right) => left.priceUsd - right.priceUsd,
      'price-desc': (left, right) => right.priceUsd - left.priceUsd,
    };
    const compare = by[this.selectionState().sort];
    return compare ? [...products].sort(compare) : products;
  }
}

function sortToApi(sort: StoreSortOption['value']): ProductSortBy | undefined {
  const known: Record<string, ProductSortBy> = {
    'price-asc': 'PriceAsc',
    'price-desc': 'PriceDesc',
    newest: 'Newest',
    oldest: 'Oldest',
    popular: 'Popular',
    alphabetical: 'NameAsc',
  };
  return known[sort];
}
