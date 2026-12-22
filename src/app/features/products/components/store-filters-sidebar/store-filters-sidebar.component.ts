import { A11yModule } from '@angular/cdk/a11y';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { afterRenderEffect, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { CurrencyService } from '../../../../core/currency/currency.service';
import { StoreCategoryNode } from '../../models/product';
import { DynamicFilterGroup, DynamicFilterOption } from '../../utils/storefront-filter.util';
import {
  categoryChain,
  clearSelection,
  countSelected,
  EMPTY_SELECTION,
  StorefrontSelection,
  toggleCategory,
  toggleValue,
} from '../../utils/storefront-selection.util';

/** A long filter shows this many values until the customer asks for the rest. */
const SHORT_LIST = 8;
/** Typing a price waits this long before the products follow. */
const TYPING_PAUSE_MS = 500;

interface CategoryRow {
  readonly id: string;
  readonly label: string;
  readonly depth: number;
  readonly count: number;
  readonly checked: boolean;
  /** Something under it is chosen. */
  readonly partly: boolean;
  readonly hasChildren: boolean;
  readonly open: boolean;
}

/**
 * The store's filter panel. It holds no choices of its own: it shows `selection` and says what it should become.
 * Every filter starts closed; a closed one tells how many of its values are chosen.
 */
@Component({
  selector: 'app-store-filters-sidebar',
  standalone: true,
  imports: [A11yModule, NgTemplateOutlet, TranslatePipe],
  host: {
    '[class.store-filters-host--collapsed]': 'collapsed() && !mobileOpen()',
    '[class.store-filters-host--preview-mobile]': "previewDevice() === 'mobile'",
  },
  templateUrl: './store-filters-sidebar.component.html',
  styleUrl: './store-filters-sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoreFiltersSidebarComponent {
  readonly selection = input<StorefrontSelection>(EMPTY_SELECTION);
  readonly filterGroups = input<readonly DynamicFilterGroup[]>([]);
  /** Every public category; only those with something on sale (`categoryCounts`) and the chosen ones are listed. */
  readonly categoryNodes = input<readonly StoreCategoryNode[]>([]);
  readonly categoryCounts = input<readonly { readonly id: string; readonly count: number }[]>([]);
  readonly language = input<string>('en');
  /** Lowest and highest selling price among the products in view, in USD (null until known). */
  readonly priceBounds = input<{ readonly min: number | null; readonly max: number | null }>({ min: null, max: null });
  /** What the choices give; shown on the button of the phone panel. */
  readonly resultCount = input<number | null>(null);
  readonly loading = input(false);
  readonly collapsed = input(false);
  readonly mobileOpen = input(false);
  /** Admin preview only: forces the phone layout (the panel as a stand-alone card) whatever the screen width. */
  readonly previewDevice = input<'desktop' | 'mobile' | null>(null);

  readonly selectionChange = output<StorefrontSelection>();
  readonly showResults = output<void>();
  readonly toggleCollapse = output<void>();
  readonly closeMobile = output<void>();

  private readonly currency = inject(CurrencyService);
  private readonly document = inject(DOCUMENT);
  private readonly closeButton = viewChild<ElementRef<HTMLElement>>('closeButton');

  protected readonly openGroups = signal<ReadonlySet<string>>(new Set());
  protected readonly fullGroups = signal<ReadonlySet<string>>(new Set());
  protected readonly openCategories = signal<ReadonlySet<string>>(new Set());
  protected readonly searches = signal<Readonly<Record<string, string | undefined>>>({});
  protected readonly selectedCount = computed(() => countSelected(this.selection()));
  protected readonly priceCount = computed(() => (this.selection().minPrice !== null ? 1 : 0) + (this.selection().maxPrice !== null ? 1 : 0));

  // ---- categories ----

  private readonly nodeById = computed(() => new Map(this.categoryNodes().map((node) => [node.id, node])));

  protected readonly categoryRows = computed<readonly CategoryRow[]>(() => {
    const byId = this.nodeById();
    const counts = new Map(this.categoryCounts().map((c) => [c.id, c.count]));
    const chosen = this.selection().categoryIds;
    const above = new Set(chosen.flatMap((id) => categoryChain(id, byId).slice(1).map((node) => node.id)));
    const shown = this.categoryNodes().filter((node) => counts.has(node.id) || chosen.includes(node.id) || above.has(node.id));
    const parentOf = (node: StoreCategoryNode) => (node.parentId && byId.has(node.parentId) ? node.parentId : null);

    const rows: CategoryRow[] = [];
    const list = (parent: string | null, depth: number) => {
      for (const node of shown.filter((n) => parentOf(n) === parent)) {
        const open = this.openCategories().has(node.id);
        rows.push({
          id: node.id,
          label: this.language() === 'ar' && node.nameAr?.trim() ? node.nameAr : node.nameEn,
          depth,
          count: counts.get(node.id) ?? 0,
          checked: chosen.includes(node.id),
          partly: above.has(node.id),
          hasChildren: shown.some((n) => n.parentId === node.id),
          open,
        });
        if (open) {
          list(node.id, depth + 1);
        }
      }
    };
    list(null, 0);
    return rows;
  });

  protected onCategory(id: string): void {
    this.selectionChange.emit({ ...this.selection(), categoryIds: toggleCategory(this.selection().categoryIds, id, this.nodeById()) });
  }

  // ---- filters ----

  protected chosenIn(groupId: string): readonly string[] {
    return this.selection().attributes[groupId] ?? [];
  }

  protected isChosen(groupId: string, optionId: string): boolean {
    return this.chosenIn(groupId).includes(optionId);
  }

  /** What is typed narrows the list; otherwise a long one is cut short. A chosen value is always there. */
  protected visibleOptions(group: DynamicFilterGroup): readonly DynamicFilterOption[] {
    const term = group.searchable ? (this.searches()[group.id] ?? '').trim().toLowerCase() : '';
    return group.options.filter(
      (option, index) =>
        this.isChosen(group.id, option.id) || (term ? option.label.toLowerCase().includes(term) : index < SHORT_LIST || this.fullGroups().has(group.id)),
    );
  }

  protected canShowMore(group: DynamicFilterGroup): boolean {
    return group.options.length > SHORT_LIST && !(group.searchable && this.searches()[group.id]?.trim());
  }

  protected onOption(group: DynamicFilterGroup, optionId: string): void {
    this.selectionChange.emit(toggleValue(this.selection(), group.id, optionId, group.multiSelect));
  }

  protected onSearch(groupId: string, event: Event): void {
    this.searches.update((all) => ({ ...all, [groupId]: (event.target as HTMLInputElement).value }));
  }

  protected flip(set: typeof this.openGroups, id: string): void {
    set.update((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }

      return next;
    });
  }

  protected onStock(event: Event): void {
    this.selectionChange.emit({ ...this.selection(), inStockOnly: (event.target as HTMLInputElement).checked });
  }

  // ---- price: typed and dragged in the shown currency, kept in USD ----

  protected readonly minText = signal('');
  protected readonly maxText = signal('');
  protected readonly currencyCode = computed(() => this.currency.currency());
  protected readonly boundMin = computed(() => Math.floor(this.currency.convertFromBase(this.priceBounds().min ?? 0)));
  protected readonly boundMax = computed(() => Math.ceil(this.currency.convertFromBase(this.priceBounds().max ?? 0)));
  protected readonly hasPriceRange = computed(() => this.priceBounds().max !== null && this.boundMax() > this.boundMin());
  protected readonly sliderMin = computed(() => this.within(parsePrice(this.minText()) ?? this.boundMin()));
  protected readonly sliderMax = computed(() => this.within(parsePrice(this.maxText()) ?? this.boundMax()));
  /** The lowest is above the highest: nothing to look for until it is put right. */
  protected readonly priceCrossed = computed(() => {
    const [min, max] = [parsePrice(this.minText()), parsePrice(this.maxText())];
    return min !== null && max !== null && min > max;
  });
  private typing: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // A price chosen elsewhere (a link, a chip, "clear all") shows up here; what is being typed is not rewritten.
    effect(() => {
      const { minPrice, maxPrice } = this.selection();
      const show = (usd: number | null, text: typeof this.minText) => {
        const value = usd === null ? null : this.toDisplay(usd);
        if (untracked(() => parsePrice(text())) !== value) {
          text.set(value === null ? '' : String(value));
        }
      };
      this.currency.currency();
      show(minPrice, this.minText);
      show(maxPrice, this.maxText);
    });

    // The phone panel is a dialog: focus goes into it, and back to where it was.
    let opener: HTMLElement | null = null;
    afterRenderEffect(() => {
      if (this.mobileOpen()) {
        opener = this.document.activeElement as HTMLElement | null;
        untracked(() => this.closeButton()?.nativeElement.focus());
      } else {
        opener?.focus?.();
        opener = null;
      }
    });

    inject(DestroyRef).onDestroy(() => clearTimeout(this.typing));
  }

  protected onPriceTyped(text: typeof this.minText, event: Event): void {
    text.set((event.target as HTMLInputElement).value);
    clearTimeout(this.typing);
    this.typing = setTimeout(() => this.applyPrice(), TYPING_PAUSE_MS);
  }

  /** Dragging only moves the handle; the products follow when it is let go. A handle at the end of the line means "no limit". */
  protected onSlide(side: 'min' | 'max', event: Event): void {
    const input = event.target as HTMLInputElement;
    if (side === 'min') {
      const value = Math.min(Number(input.value), this.sliderMax());
      this.minText.set(value <= this.boundMin() ? '' : String(value));
      input.value = String(value);
    } else {
      const value = Math.max(Number(input.value), this.sliderMin());
      this.maxText.set(value >= this.boundMax() ? '' : String(value));
      input.value = String(value);
    }
  }

  protected applyPrice(): void {
    clearTimeout(this.typing);
    if (this.priceCrossed()) {
      return;
    }

    const usd = (text: string, current: number | null) => {
      const value = parsePrice(text);
      return value === null ? null : current !== null && this.toDisplay(current) === value ? current : this.currency.convertToBase(value);
    };
    const current = this.selection();
    const next = { ...current, minPrice: usd(this.minText(), current.minPrice), maxPrice: usd(this.maxText(), current.maxPrice) };
    if (next.minPrice !== current.minPrice || next.maxPrice !== current.maxPrice) {
      this.selectionChange.emit(next);
    }
  }

  protected resetPrice(): void {
    this.minText.set('');
    this.maxText.set('');
    this.applyPrice();
  }

  private within(value: number): number {
    return Math.min(this.boundMax(), Math.max(this.boundMin(), value));
  }

  private toDisplay(usd: number): number {
    return Math.round(this.currency.convertFromBase(usd) * 100) / 100;
  }

  // ---- the panel itself ----

  protected onClear(): void {
    clearTimeout(this.typing);
    this.minText.set('');
    this.maxText.set('');
    this.selectionChange.emit(clearSelection(this.selection()));
  }

  protected onShowResults(): void {
    this.applyPrice();
    this.showResults.emit();
  }

  protected onEscape(): void {
    if (this.mobileOpen()) {
      this.closeMobile.emit();
    }
  }
}

function parsePrice(text: string): number | null {
  const value = Number(text.trim() || NaN);
  return Number.isFinite(value) && value >= 0 ? value : null;
}
