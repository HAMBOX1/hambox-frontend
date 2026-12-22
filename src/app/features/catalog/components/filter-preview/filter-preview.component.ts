import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { SelectModule } from 'primeng/select';
import { firstValueFrom } from 'rxjs';

import { ProductFacetGroup, StorefrontFilterPanel } from '../../models/product.model';
import { CategoryFilterItem } from '../../models/category.model';
import { ProductApiService } from '../../services/product-api.service';
import { PreviewLanguageDirective } from './preview-language.directive';
import { StoreFiltersSidebarComponent } from '../../../products/components/store-filters-sidebar/store-filters-sidebar.component';
import { StoreCategoryNode } from '../../../products/models/product';
import { Products } from '../../../products/services/products';
import { toFilterQuery } from '../../../products/services/products.facade';
import { DynamicFilterGroup, mapFacetGroups } from '../../../products/utils/storefront-filter.util';
import { EMPTY_SELECTION, sameSelection, StorefrontSelection } from '../../../products/utils/storefront-selection.util';

/**
 * Live preview of the storefront filter panel, on a desktop or a phone, in English or Arabic. It is the real panel the
 * store uses, fed with the real products and filters of the chosen platform / category. While you edit a list, the
 * unsaved order, names, search boxes and visibility are applied on top, so you can see the result before saving. Ticking
 * works as it does on the store, and nothing ticked here is saved anywhere.
 */
@Component({
  selector: 'app-filter-preview',
  standalone: true,
  imports: [FormsModule, TranslatePipe, SelectModule, StoreFiltersSidebarComponent, PreviewLanguageDirective],
  template: `
    <div class="pv">
      <div class="pv__controls">
        <label class="pv__field">
          <span>{{ 'ADMIN.FILTER_SHEETS.PV_SCOPE' | translate }}</span>
          <p-select
            [options]="[{ id: 'all', label: 'ADMIN.FILTER_SHEETS.ALL_PRODUCTS' | translate }, ...scopeOptions()]"
            optionLabel="label"
            optionValue="id"
            [filter]="true"
            appendTo="body"
            [ngModel]="categoryId()"
            (ngModelChange)="open($event)"
          />
        </label>
        <div class="pv__toggle" role="group" [attr.aria-label]="'ADMIN.FILTER_SHEETS.PV_DEVICE' | translate">
          <button type="button" [class.is-active]="device() === 'desktop'" (click)="device.set('desktop')"><i class="pi pi-desktop"></i> {{ 'ADMIN.FILTER_SHEETS.PV_DESKTOP' | translate }}</button>
          <button type="button" [class.is-active]="device() === 'mobile'" (click)="device.set('mobile')"><i class="pi pi-mobile"></i> {{ 'ADMIN.FILTER_SHEETS.PV_MOBILE' | translate }}</button>
        </div>
        <div class="pv__toggle" role="group" [attr.aria-label]="'ADMIN.FILTER_SHEETS.PV_LANG' | translate">
          <button type="button" [class.is-active]="lang() === 'en'" (click)="lang.set('en')">English</button>
          <button type="button" [class.is-active]="lang() === 'ar'" (click)="lang.set('ar')">العربية</button>
        </div>
      </div>

      @if (usesDraft()) {
        <p class="pv__note">{{ 'ADMIN.FILTER_SHEETS.PV_DRAFT' | translate }}</p>
      } @else {
        <p class="pv__note">{{ 'ADMIN.FILTER_SHEETS.PV_LIVE' | translate }}</p>
      }

      @if (loading()) {
        <p class="pv__note">{{ 'ADMIN.FILTER_SHEETS.LOADING' | translate }}</p>
      }

      <div class="pv__stage" [class.pv__stage--mobile]="device() === 'mobile'">
        <div class="pv__frame" [class.pv__frame--mobile]="device() === 'mobile'" [attr.dir]="lang() === 'ar' ? 'rtl' : 'ltr'">
          <app-store-filters-sidebar
            [appPreviewLanguage]="lang()"
            [selection]="selection()"
            [filterGroups]="groups()"
            [categoryNodes]="nodes()"
            [categoryCounts]="panel()?.categories ?? []"
            [language]="lang()"
            [priceBounds]="{ min: panel()?.minPrice ?? null, max: panel()?.maxPrice ?? null }"
            [resultCount]="panel()?.resultCount ?? null"
            [loading]="loading()"
            [previewDevice]="device()"
            (selectionChange)="selection.set($event)"
          />
        </div>
      </div>
    </div>
  `,
  styles: `
    .pv {
      display: grid;
      gap: 0.85rem;
    }

    .pv__controls {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 1rem;
    }

    .pv__field {
      display: grid;
      gap: 0.3rem;
      min-width: 16rem;
      font-weight: 600;
      font-size: 0.85rem;
    }

    .pv__toggle {
      display: inline-flex;
      border: 1px solid var(--admin-border-default);
      border-radius: 999px;
      overflow: hidden;
    }

    .pv__toggle button {
      padding: 0.5rem 0.9rem;
      border: 0;
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }

    .pv__toggle button.is-active {
      background: color-mix(in srgb, var(--admin-primary) 18%, transparent);
      color: var(--admin-primary);
    }

    .pv__note {
      margin: 0;
      color: var(--admin-text-secondary);
    }

    .pv__stage {
      display: flex;
      justify-content: flex-start;
      padding: 1rem;
      border: 1px dashed var(--admin-border-default);
      border-radius: 0.75rem;
      background: var(--admin-surface-muted, transparent);
    }

    .pv__stage--mobile {
      justify-content: center;
    }

    .pv__frame {
      width: 100%;
      max-width: 19rem;
    }

    // A phone-sized frame; "transform" keeps the panel's fixed-position drawer styles inside it.
    .pv__frame--mobile {
      width: 23.5rem;
      max-width: 100%;
      padding: 0.75rem;
      border: 6px solid var(--admin-border-strong, #444);
      border-radius: 1.75rem;
      transform: translateZ(0);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterPreviewComponent {
  private readonly productApi = inject(ProductApiService);
  private readonly products = inject(Products);

  /** The list being edited on the Filter lists tab (unsaved); applied on top when it is the previewed category. */
  readonly draftItems = input<readonly CategoryFilterItem[]>([]);
  /** The category whose list is open in the editor ('00000000-…' for the store-wide default). */
  readonly editedCategoryId = input('all');
  readonly scopeOptions = input<readonly { id: string; label: string }[]>([]);

  protected readonly selection = signal<StorefrontSelection>(EMPTY_SELECTION);
  /** The one category being looked at, 'all' for none; null when several are ticked. */
  protected readonly categoryId = computed(() => {
    const chosen = this.selection().categoryIds;
    return chosen.length === 0 ? 'all' : chosen.length === 1 ? chosen[0] : null;
  });
  protected readonly device = signal<'desktop' | 'mobile'>('desktop');
  protected readonly lang = signal<'en' | 'ar'>('en');
  protected readonly loading = signal(false);
  protected readonly panel = signal<StorefrontFilterPanel | null>(null);
  private latest = 0;
  protected readonly nodes = signal<readonly StoreCategoryNode[]>([]);

  protected readonly usesDraft = computed(
    () => this.draftItems().length > 0 && (this.categoryId() === this.editedCategoryId() || (this.editedCategoryId() === '00000000-0000-0000-0000-000000000000' && this.categoryId() === 'all')),
  );

  protected readonly groups = computed<readonly DynamicFilterGroup[]>(() => {
    const language = this.lang();
    const facets = this.panel()?.groups ?? [];
    if (!this.usesDraft()) {
      return mapFacetGroups(facets, language);
    }

    // The editor's order, visibility and names on top of the real facets (a filter with no products here is not shown).
    const byKey = new Map(facets.map((facet) => [facet.key, facet]));
    const ordered: ProductFacetGroup[] = [];
    for (const item of this.draftItems()) {
      const facet = byKey.get(item.groupKey);
      if (facet && item.isVisible) {
        ordered.push({
          ...facet,
          displayName: item.displayNameEn?.trim() || facet.displayName,
          displayNameAr: item.displayNameAr?.trim() || facet.displayNameAr,
          isSearchable: item.isSearchable ?? false,
        });
      }
    }

    return mapFacetGroups(ordered, language);
  });

  constructor() {
    effect(() => {
      const edited = this.editedCategoryId();
      untracked(() => this.open(edited === '00000000-0000-0000-0000-000000000000' ? 'all' : edited));
    });

    effect(() => {
      const selection = this.selection();
      untracked(() => void this.load(selection));
    });

    void this.products.getCategoryNodes().then((nodes) => this.nodes.set(nodes)).catch(() => this.nodes.set([]));
  }

  protected open(categoryId: string): void {
    this.selection.set({ ...EMPTY_SELECTION, categoryIds: categoryId === 'all' ? [] : [categoryId] });
  }

  private async load(selection: StorefrontSelection): Promise<void> {
    const request = ++this.latest;
    this.loading.set(true);
    try {
      const panel = await firstValueFrom(this.productApi.getFilterPanel(toFilterQuery(selection)));
      if (request === this.latest) {
        this.panel.set(panel);
        const settled = { ...selection, attributes: panel.appliedAttributes };
        if (!sameSelection(settled, selection)) {
          this.selection.set(settled);
        }
      }
    } catch {
      if (request === this.latest) {
        this.panel.set(null);
      }
    } finally {
      if (request === this.latest) {
        this.loading.set(false);
      }
    }
  }
}
