import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { firstValueFrom } from 'rxjs';

import { PERMISSIONS } from '../../../../core/permissions/permission.constants';
import { AdminPageHeaderComponent } from '../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../shared/components/admin/admin-breadcrumb.helpers';
import { HasPermissionPipe } from '../../../../shared/pipes/has-permission.pipe';
import {
  AvailableFilterGroup,
  CategoryFilterConfig,
  CategoryFilterItem,
  CategoryTreeItem,
  FilterListVersion,
} from '../../models/category.model';
import { CategoryApiService } from '../../services/category-api.service';
import { CatalogSheetActionsComponent } from '../../components/catalog-sheet-actions/catalog-sheet-actions.component';
import { FilterPreviewComponent } from '../../components/filter-preview/filter-preview.component';
import { FilterImportExportComponent } from '../../components/filter-import-export/filter-import-export.component';
import { FilterLibraryComponent } from '../../components/filter-library/filter-library.component';

import { TranslateService, TranslatePipe } from '@ngx-translate/core';
/** The all-zero id addresses the store-wide default list on the backend. */
const DEFAULT_LIST_ID = '00000000-0000-0000-0000-000000000000';

interface CategoryRow {
  readonly id: string;
  readonly name: string;
  readonly depth: number;
}

/**
 * Admin editor for the storefront filter lists: pick a category (or the store-wide default), then choose which
 * filters customers see there, in what order and under what names. Categories without their own list inherit
 * their parent's, then the default.
 */
@Component({
  selector: 'app-storefront-filters-page',
  standalone: true,
  imports: [DatePipe, TranslatePipe, 
    FormsModule,
    ButtonModule,
    InputTextModule,
    MultiSelectModule,
    SelectModule,
    ToastModule,
    HasPermissionPipe,
    AdminPageHeaderComponent,
    CatalogSheetActionsComponent,
    FilterLibraryComponent,
    FilterImportExportComponent,
    FilterPreviewComponent,
  ],
  providers: [MessageService],
  templateUrl: './storefront-filters-page.component.html',
  styleUrl: './storefront-filters-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StorefrontFiltersPageComponent implements OnInit {
  private readonly translate = inject(TranslateService);
  private readonly categoryApi = inject(CategoryApiService);
  private readonly messages = inject(MessageService);

  protected readonly permissions = PERMISSIONS;
  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.NAV.STOREFRONT_FILTERS' });
  protected readonly defaultListId = DEFAULT_LIST_ID;

  protected readonly rows = signal<readonly CategoryRow[]>([]);
  protected readonly selectedId = signal<string>(DEFAULT_LIST_ID);
  protected readonly config = signal<CategoryFilterConfig | null>(null);
  protected readonly items = signal<readonly CategoryFilterItem[]>([]);
  protected readonly dirty = signal(false);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly addKey = signal<string | null>(null);
  protected readonly tab = signal<'lists' | 'library' | 'sheets' | 'preview'>('lists');
  protected readonly dragIndex = signal<number | null>(null);
  protected readonly versions = signal<readonly FilterListVersion[]>([]);

  protected async restoreVersion(version: FilterListVersion): Promise<void> {
    if (!confirm('Bring back this earlier version of the list? The current list is kept as a version too.')) {
      return;
    }

    try {
      await firstValueFrom(this.categoryApi.restoreCategoryFilterVersion(this.selectedId(), version.id));
      this.messages.add({ severity: 'success', summary: 'Earlier version restored', life: 3000 });
      await this.loadConfig(this.selectedId());
    } catch {
      this.messages.add({ severity: 'error', summary: 'Could not restore that version', life: 4000 });
    }
  }

  /** The preview's category choices: everything, then every category. */
  protected readonly previewScopes = computed(() => [{ id: 'all', label: 'All products' }, ...this.scopeOptions()]);

  /** Platforms and categories a library filter can be limited to. */
  protected readonly scopeOptions = computed(() => this.rows().map((row) => ({ id: row.id, label: `${'— '.repeat(row.depth)}${row.name}` })));

  protected onDragStart(index: number): void {
    this.dragIndex.set(index);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  /** Drops the dragged filter in front of the one it was dropped on. */
  protected onDrop(event: DragEvent, targetIndex: number): void {
    event.preventDefault();
    const from = this.dragIndex();
    this.dragIndex.set(null);
    if (from === null || from === targetIndex) {
      return;
    }

    const list = [...this.items()];
    const [moved] = list.splice(from, 1);
    list.splice(targetIndex, 0, moved);
    this.items.set(list);
    this.dirty.set(true);
  }

  protected readonly selectedName = computed(() => {
    const id = this.selectedId();
    return id === DEFAULT_LIST_ID ? 'Default (all categories)' : (this.rows().find((r) => r.id === id)?.name ?? '');
  });

  protected readonly available = computed<readonly AvailableFilterGroup[]>(() => {
    const listed = new Set(this.items().map((i) => i.groupKey));
    return (this.config()?.availableGroups ?? []).filter((g) => !listed.has(g.groupKey));
  });

  protected readonly sourceNote = computed(() => {
    const cfg = this.config();
    if (!cfg) {
      return '';
    }

    if (cfg.hasOwnList) {
      return 'This category has its own filter list.';
    }

    if (cfg.inheritedFromCategoryId) {
      const parent = this.rows().find((r) => r.id === cfg.inheritedFromCategoryId)?.name ?? 'a parent category';
      return `No list of its own: it uses the list of “${parent}”. Changing anything below creates a separate list for this category.`;
    }

    if (cfg.inheritedFromDefault) {
      return 'No list of its own: it uses the store-wide default list. Changing anything below creates a separate list for this category.';
    }

    return 'Nothing is configured yet, so customers currently see every option group as a filter. Add the filters you want and save.';
  });

  ngOnInit(): void {
    void this.loadCategories().then(() => this.select(DEFAULT_LIST_ID));
  }

  protected select(id: string): void {
    this.selectedId.set(id);
    void this.loadConfig(id);
  }

  protected rename(index: number, field: 'displayNameEn' | 'displayNameAr', value: string): void {
    this.patchItem(index, { [field]: value });
  }

  protected toggleVisible(index: number, visible: boolean): void {
    this.patchItem(index, { isVisible: visible });
  }

  /** Filters this one can depend on: any other filter in the same list. */
  protected parentChoices(index: number): readonly { groupKey: string; name: string }[] {
    return this.items()
      .filter((_, i) => i !== index)
      .map((i) => ({ groupKey: i.groupKey, name: i.displayNameEn?.trim() || i.defaultName }));
  }

  protected valueChoices(groupKey: string | null): readonly { value: string; label: string }[] {
    if (!groupKey) {
      return [];
    }

    return this.config()?.groupValues.find((g) => g.groupKey === groupKey)?.values ?? [];
  }

  protected setDependsOnGroup(index: number, groupKey: string | null): void {
    this.patchItem(index, { dependsOnGroupKey: groupKey, dependsOnValues: [] });
  }

  protected setDependsOnValues(index: number, values: readonly string[] | null): void {
    this.patchItem(index, { dependsOnValues: values ?? [] });
  }

  protected move(index: number, delta: number): void {
    const target = index + delta;
    const list = [...this.items()];
    if (target < 0 || target >= list.length) {
      return;
    }

    [list[index], list[target]] = [list[target], list[index]];
    this.items.set(list);
    this.dirty.set(true);
  }

  protected remove(index: number): void {
    this.items.set(this.items().filter((_, i) => i !== index));
    this.dirty.set(true);
  }

  protected addFilter(): void {
    const key = this.addKey();
    const group = this.available().find((g) => g.groupKey === key);
    if (!group) {
      return;
    }

    this.items.set([
      ...this.items(),
      {
        groupKey: group.groupKey,
        defaultName: group.defaultName,
        displayNameEn: null,
        displayNameAr: null,
        isVisible: true,
        productCount: group.productCount,
        dependsOnGroupKey: null,
        dependsOnValues: [],
      },
    ]);
    this.addKey.set(null);
    this.dirty.set(true);
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    try {
      await firstValueFrom(
        this.categoryApi.saveCategoryFilterConfig(
          this.selectedId(),
          this.items().map((i) => ({
            groupKey: i.groupKey,
            displayNameEn: i.displayNameEn?.trim() || null,
            displayNameAr: i.displayNameAr?.trim() || null,
            isVisible: i.isVisible,
            dependsOnGroupKey: i.dependsOnGroupKey && i.dependsOnValues.length > 0 ? i.dependsOnGroupKey : null,
            dependsOnValues: i.dependsOnGroupKey ? i.dependsOnValues : [],
          })),
        ),
      );
      this.messages.add({ severity: 'success', summary: this.translate.instant('ADMIN.CATALOG_TOASTS.FILTERS_SAVED'), life: 3000 });
      await this.loadConfig(this.selectedId());
    } catch {
      this.messages.add({ severity: 'error', summary: this.translate.instant('ADMIN.CATALOG_TOASTS.FILTERS_SAVE_FAILED'), detail: this.translate.instant('ADMIN.CATALOG_TOASTS.TRY_AGAIN'), life: 5000 });
    } finally {
      this.saving.set(false);
    }
  }

  protected async resetToInherited(): Promise<void> {
    this.saving.set(true);
    try {
      await firstValueFrom(this.categoryApi.resetCategoryFilterConfig(this.selectedId()));
      this.messages.add({ severity: 'success', summary: this.translate.instant('ADMIN.CATALOG_TOASTS.LIST_REMOVED'), detail: this.translate.instant('ADMIN.CATALOG_TOASTS.CATEGORY_INHERITS'), life: 3000 });
      await this.loadConfig(this.selectedId());
    } catch {
      this.messages.add({ severity: 'error', summary: this.translate.instant('ADMIN.CATALOG_TOASTS.LIST_RESET_FAILED'), life: 5000 });
    } finally {
      this.saving.set(false);
    }
  }

  private patchItem(index: number, patch: Partial<CategoryFilterItem>): void {
    this.items.set(this.items().map((item, i) => (i === index ? { ...item, ...patch } : item)));
    this.dirty.set(true);
  }

  private async loadConfig(id: string): Promise<void> {
    this.loading.set(true);
    try {
      const cfg = await firstValueFrom(this.categoryApi.getCategoryFilterConfig(id));
      if (this.selectedId() !== id) {
        return;
      }

      this.config.set(cfg);
      this.items.set(cfg.items);
      this.dirty.set(false);
      void firstValueFrom(this.categoryApi.getCategoryFilterHistory(id)).then((list) => this.versions.set(list)).catch(() => this.versions.set([]));
    } catch {
      this.config.set(null);
      this.items.set([]);
      this.messages.add({ severity: 'error', summary: this.translate.instant('ADMIN.CATALOG_TOASTS.FILTERS_LOAD_FAILED'), life: 5000 });
    } finally {
      this.loading.set(false);
    }
  }

  private async loadCategories(): Promise<void> {
    try {
      const tree = await firstValueFrom(this.categoryApi.getCategoryTree());
      this.rows.set(this.flatten(tree));
    } catch {
      this.rows.set([]);
    }
  }

  /** Depth-first, siblings in their configured order, so the list reads like the category tree. */
  private flatten(tree: readonly CategoryTreeItem[]): CategoryRow[] {
    const byParent = new Map<string | null, CategoryTreeItem[]>();
    for (const item of tree) {
      const key = item.parentId ?? null;
      byParent.set(key, [...(byParent.get(key) ?? []), item]);
    }

    const out: CategoryRow[] = [];
    const walk = (parent: string | null, depth: number): void => {
      const children = (byParent.get(parent) ?? []).sort((a, b) => a.sortOrder - b.sortOrder);
      for (const child of children) {
        out.push({ id: child.id, name: child.nameEn, depth });
        walk(child.id, depth + 1);
      }
    };

    walk(null, 0);
    return out;
  }
}
