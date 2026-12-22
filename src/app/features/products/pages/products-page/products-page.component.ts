import { AnalyticsService } from '../../../../core/analytics/analytics.service';
import { TranslationService } from '../../../../core/i18n/translation.service';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';

import { Home } from '../../../home/services/home';
import { StorefrontNavComponent } from '../../../../shared/components/storefront-nav/storefront-nav.component';
import { StorefrontFooterComponent } from '../../../../shared/components/storefront-footer/storefront-footer.component';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { LoadingSkeletonComponent } from '../../../../shared/components/loading-skeleton/loading-skeleton.component';
import { StoreFiltersSidebarComponent } from '../../components/store-filters-sidebar/store-filters-sidebar.component';
import { StoreToolbarComponent } from '../../components/store-toolbar/store-toolbar.component';
import { StoreViewModeSwitcherComponent } from '../../components/store-view-mode-switcher/store-view-mode-switcher.component';
import { StoreCategoryNavComponent } from '../../components/store-category-nav/store-category-nav.component';
import { StoreFlashHeroComponent } from '../../components/store-flash-hero/store-flash-hero.component';
import { StoreProductCardComponent } from '../../components/store-product-card/store-product-card.component';
import { StoreProductListItemComponent } from '../../components/store-product-list-item/store-product-list-item.component';
import { StoreAppliedFiltersComponent } from '../../components/store-applied-filters/store-applied-filters.component';
import { StorefrontNavLinksService } from '../../../home/services/storefront-nav-links.service';
import { ProductsFacade } from '../../services/products.facade';
import { StorefrontFilterPanelService } from '../../services/storefront-filter-panel.service';
import { clearSelection, EMPTY_SELECTION, readSelection, sameSelection, StorefrontSelection, writeSelection } from '../../utils/storefront-selection.util';
import { StorefrontViewModeService } from '../../services/storefront-view-mode.service';

@Component({
  selector: 'app-products-page',
  standalone: true,
  imports: [
    PaginatorModule,
    TranslatePipe,
    StorefrontNavComponent,
    StorefrontFooterComponent,
    EmptyStateComponent,
    LoadingSkeletonComponent,
    StoreFiltersSidebarComponent,
    StoreToolbarComponent,
    StoreViewModeSwitcherComponent,
    StoreCategoryNavComponent,
    StoreFlashHeroComponent,
    StoreProductCardComponent,
    StoreProductListItemComponent,
    StoreAppliedFiltersComponent,
  ],
  providers: [ProductsFacade],
  templateUrl: './products-page.component.html',
  styleUrl: './products-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductsPageComponent implements OnInit {
  private readonly analytics = inject(AnalyticsService);
  private readonly facade = inject(ProductsFacade);
  private readonly home = inject(Home);
  private readonly filterPanel = inject(StorefrontFilterPanelService);
  private readonly viewModeService = inject(StorefrontViewModeService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly toolbarSection = viewChild<ElementRef<HTMLElement>>('toolbarSection');

  /** The sort / filter / view bar is in view; once it scrolls away a small side tab takes its place. */
  protected readonly toolbarVisible = signal(true);
  protected readonly quickPanelOpen = signal(false);

  protected readonly navLinks = inject(StorefrontNavLinksService).links;

  protected readonly flashDealCount = signal(0);
  protected readonly flashDealsVisible = signal(false);
  protected readonly flashCountdownSeconds = signal(0);
  protected readonly flashSectionTitle = signal('Flash Deals');
  protected readonly flashSectionSubtitle = signal('');
  protected readonly flashCountdownEnabled = signal(true);

  protected readonly language = inject(TranslationService).language;
  protected readonly selection = this.facade.selection;
  protected readonly selectedCount = this.facade.selectedCount;
  protected readonly chips = this.facade.chips;
  protected readonly products = this.facade.items;
  protected readonly categories = this.facade.categoryPills;
  protected readonly sortOptions = this.facade.sortOptions;
  protected readonly loading = this.facade.loading;
  protected readonly error = this.facade.error;
  protected readonly isEmpty = this.facade.isEmpty;
  protected readonly totalCount = this.facade.totalCount;
  protected readonly pageNumber = this.facade.pageNumber;
  protected readonly pageSize = this.facade.pageSize;

  protected readonly panel = this.facade.panel;
  protected readonly panelSelection = this.facade.panelSelection;
  protected readonly panelLoading = this.facade.panelLoading;
  protected readonly panelResultCount = this.facade.panelResultCount;
  protected readonly filterGroups = this.facade.filterGroups;
  protected readonly categoryNodes = this.facade.categoryNodes;
  protected readonly filtersCollapsed = this.filterPanel.collapsed;
  protected readonly filtersMobileOpen = this.filterPanel.mobileDrawerOpen;
  protected readonly viewMode = this.viewModeService.mode;

  constructor() {
    this.viewModeService.ensureLoaded();
    void this.facade.loadCategories().then(() => this.settleAddress());

    // The address is what the page shows: a link, a reload, back and forward all come through here.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const selection = readSelection((name) => params.get(name));
      if (selection.searchTerm && selection.searchTerm !== this.facade.selection().searchTerm) {
        this.analytics.search(selection.searchTerm);
      }

      if (this.facade.isDrafting() && !sameSelection(selection, this.facade.selection())) {
        this.filterPanel.closeMobileDrawer();
      }

      void this.facade.apply(selection).then(() => this.settleAddress());
    });
    this.destroyRef.onDestroy(() => this.filterPanel.closeMobileDrawer());

    afterNextRender(() => {
      const section = this.toolbarSection()?.nativeElement;
      if (!section || typeof IntersectionObserver === 'undefined') {
        return;
      }

      // The top bar covers the first 56px, so the bar counts as gone once it slides under it.
      const observer = new IntersectionObserver(
        ([entry]) => {
          this.toolbarVisible.set(entry.isIntersecting);
          if (entry.isIntersecting) {
            this.quickPanelOpen.set(false);
          }
        },
        { rootMargin: '-56px 0px 0px 0px' },
      );
      observer.observe(section);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  ngOnInit(): void {
    void this.loadFlashDeals();
  }

  /** The bar at the top goes to one category and starts afresh there. */
  protected onCategoryChange(categoryId: string): void {
    const current = this.selection();
    void this.change({
      ...EMPTY_SELECTION,
      searchTerm: current.searchTerm,
      section: current.section,
      sort: current.sort,
      categoryIds: categoryId === 'all' ? [] : [categoryId],
    });
  }

  /** Shows a new selection and puts it in the address, so that "back" returns to the one before. */
  protected async change(selection: StorefrontSelection): Promise<void> {
    if (sameSelection(selection, this.selection())) {
      return;
    }

    await Promise.all([
      this.facade.apply(selection),
      this.router.navigate([], { relativeTo: this.route, queryParams: writeSelection(selection), queryParamsHandling: 'merge' }),
    ]);
    this.settleAddress();
  }

  /** Choices that turned out not to exist here leave the address too. */
  private settleAddress(): void {
    if (this.router.currentNavigation()) {
      return; // on its way to a newer choice, which settles the address itself
    }

    const selection = this.facade.selection();
    const params = this.route.snapshot.queryParamMap;
    if (!sameSelection(selection, readSelection((name) => params.get(name)))) {
      void this.router.navigate([], { relativeTo: this.route, queryParams: writeSelection(selection), queryParamsHandling: 'merge', replaceUrl: true });
    }
  }

  protected onSortChange(sort: string): void {
    void this.change({ ...this.selection(), sort });
    this.quickPanelOpen.set(false);
  }

  protected toggleQuickPanel(): void {
    this.quickPanelOpen.update((open) => !open);
  }

  protected closeQuickPanel(): void {
    this.quickPanelOpen.set(false);
  }

  /** On a phone the choices wait for "show results"; elsewhere the products follow at once. */
  protected onPanelChange(selection: StorefrontSelection): void {
    void (this.facade.isDrafting() ? this.facade.changeDraft(selection) : this.change(selection));
  }

  protected onShowResults(): void {
    const selection = this.panelSelection();
    this.onCloseMobileFilters();
    // Fewer results can leave someone who had scrolled down at the footer: bring the first ones back into view.
    void this.change(selection).then(() => this.toolbarSection()?.nativeElement.scrollIntoView({ block: 'start' }));
  }

  protected onClearAll(): void {
    void this.change(clearSelection(this.selection()));
  }

  protected onToggleFiltersCollapse(): void {
    this.filterPanel.toggle();
  }

  protected onOpenMobileFilters(): void {
    this.quickPanelOpen.set(false);
    this.facade.startDraft();
    this.filterPanel.openMobileDrawer();
  }

  protected onCloseMobileFilters(): void {
    this.facade.discardDraft();
    this.filterPanel.closeMobileDrawer();
  }

  protected onPageChange(event: PaginatorState): void {
    const rows = event.rows ?? this.pageSize();
    void this.facade.goToPage(Math.floor((event.first ?? 0) / rows) + 1, rows);
  }

  protected retryLoad(): void {
    void this.facade.retry();
  }

  private async loadFlashDeals(): Promise<void> {
    try {
      const data = await this.home.loadHomeData();
      this.flashDealCount.set(data.featuredProducts.length);
      this.flashDealsVisible.set(data.content.flashDeals.visible && data.featuredProducts.length > 0);
      this.flashCountdownSeconds.set(data.content.flashDeals.countdownSeconds);
      this.flashSectionTitle.set(data.content.flashDeals.sectionTitle);
      this.flashSectionSubtitle.set(data.content.flashDeals.sectionSubtitle);
      this.flashCountdownEnabled.set(data.content.flashDeals.countdownEnabled);
    } catch {
      this.flashDealsVisible.set(false);
    }
  }
}
