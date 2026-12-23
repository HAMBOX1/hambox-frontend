import { ChangeDetectionStrategy, Component, computed, DestroyRef, HostListener, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { firstValueFrom } from 'rxjs';

import { HasUnsavedChanges } from '../../../../core/guards/unsaved-changes.guard';
import { SupportedLanguageId } from '../../../../core/i18n/locale.model';
import { ApiError } from '../../../../core/models/api-error.model';
import { PERMISSIONS } from '../../../../core/permissions/permission.constants';
import { AdminPageHeaderComponent } from '../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../shared/components/admin/admin-breadcrumb.helpers';
import { MediaPickerComponent } from '../../../../shared/components/admin/media-picker/media-picker.component';
import { StoreMenuPanelComponent } from '../../../../shared/components/store-menu/store-menu-panel.component';
import { HasPermissionPipe } from '../../../../shared/pipes/has-permission.pipe';
import { CategoryTreeItem } from '../../models/category.model';
import { CategoryApiService } from '../../services/category-api.service';
import { FilterDefinition, FilterLibraryApiService } from '../../services/filter-library-api.service';
import { StoreMenuApiService } from './store-menu-api.service';
import {
  canHold,
  EMPTY_CONTENT,
  MENU_TABS,
  MenuEditor,
  MenuItem,
  MenuItemContent,
  MenuItemKind,
  menuRows,
  moveItem,
  placeUnder,
  possibleParents,
  removeItem,
} from './store-menu-draft';

type Target = 'none' | 'category' | 'url' | 'tab';
const PREVIEW_AFTER_MS = 500;

/** Arranges the store's menu. Everything happens on a copy, shown as customers would see it, until it is saved as a whole. */
@Component({
  selector: 'app-store-menu-page',
  standalone: true,
  imports: [
    TranslatePipe, FormsModule, ButtonModule, InputTextModule, MultiSelectModule, SelectModule, ToastModule, HasPermissionPipe,
    AdminPageHeaderComponent, MediaPickerComponent, StoreMenuPanelComponent,
  ],
  providers: [MessageService],
  templateUrl: './store-menu-page.component.html',
  styleUrl: './store-menu-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoreMenuPageComponent implements OnInit, HasUnsavedChanges {
  private readonly api = inject(StoreMenuApiService);
  private readonly categoryApi = inject(CategoryApiService);
  private readonly filterApi = inject(FilterLibraryApiService);
  private readonly messages = inject(MessageService);
  private readonly translate = inject(TranslateService);

  protected readonly permissions = PERMISSIONS;
  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.NAV.STORE_MENU' });
  protected readonly tabs = MENU_TABS;

  protected readonly editor = signal<MenuEditor | null>(null);
  protected readonly items = signal<readonly MenuItem[]>([]);
  protected readonly tab = signal<string>('categories');
  protected readonly selectedId = signal<string | null>(null);
  protected readonly dirty = signal(false);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);
  /** Why the server would not take the menu as it is now. */
  protected readonly invalid = signal<string | null>(null);
  protected readonly previewLanguage = signal<SupportedLanguageId>(this.translate.getCurrentLang() === 'ar' ? 'ar' : 'en');
  /** What kind of place the selected item goes to, before the place itself is filled in. */
  private readonly pendingTarget = signal<Target | null>(null);

  private readonly categories = signal<readonly CategoryTreeItem[]>([]);
  protected readonly filters = signal<readonly FilterDefinition[]>([]);

  protected readonly rows = computed(() => menuRows(this.items(), this.tab()));
  protected readonly states = computed(() => new Map((this.editor()?.states ?? []).map((s) => [s.id, s])));
  protected readonly selected = computed(() => this.items().find((i) => i.id === this.selectedId()) ?? null);
  protected readonly hasBrands = computed(() => this.items().some((i) => i.content.kind === 'Brands'));
  protected readonly needsAttention = computed(() => (this.editor()?.states ?? []).filter((s) => s.problem !== 'None').length);
  protected readonly categoryNames = computed(() => new Map(this.categoryChoices().map((c) => [c.id, c.label.replace(/^(— )+/, '')])));

  protected readonly categoryChoices = computed(() => {
    const all = this.categories();
    const below = (parentId: string | null, depth: number): { id: string; label: string }[] =>
      all
        .filter((c) => (c.parentId ?? null) === parentId)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .flatMap((c) => [{ id: c.id, label: `${'— '.repeat(depth)}${this.arabic() ? c.nameAr || c.nameEn : c.nameEn}` }, ...below(c.id, depth + 1)]);
    return below(null, 0);
  });

  protected readonly parentChoices = computed(() => {
    const item = this.selected();
    return item
      ? [{ id: null, label: this.text('TOP_LEVEL') }, ...possibleParents(this.items(), item).map((row) => ({ id: row.item.id, label: `${'— '.repeat(row.depth)}${this.nameOf(row.item)}` }))]
      : [];
  });

  protected readonly target = computed<Target>(() => {
    const content = this.selected()?.content;
    return this.pendingTarget() ?? (content?.url ? 'url' : content?.opensTab ? 'tab' : content?.categoryId || content?.filters ? 'category' : 'none');
  });

  protected readonly targetChoices = (['none', 'category', 'url', 'tab'] as const).map((value) => ({ value, label: this.text(`TARGETS.${value}`) }));
  protected readonly filterChoices = computed(() => this.filters().map((f) => ({ key: f.key, label: this.arabic() ? f.nameAr || f.nameEn : f.nameEn })));
  protected readonly tabChoices = computed(() => MENU_TABS.filter((t) => t !== 'service' && t !== this.tab()).map((key) => ({ key, label: this.text(`TABS.${key}`) })));
  protected readonly chosenFilters = computed(() => Object.entries(this.selected()?.content.filters ?? {}).map(([key, values]) => ({ key, values })));
  protected readonly unusedFilters = computed(() => this.filterChoices().filter((f) => !this.chosenFilters().some((c) => c.key === f.key)));

  private previewTimer: ReturnType<typeof setTimeout> | undefined;
  // Only the answer about the latest draft counts.
  private latest = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.previewTimer));
  }

  ngOnInit(): void {
    void this.load();
    void firstValueFrom(this.categoryApi.getCategoryTree()).then((list) => this.categories.set(list)).catch(() => this.toast('error', 'LOAD_FAILED'));
    void firstValueFrom(this.filterApi.list()).then((list) => this.filters.set(list)).catch(() => this.toast('error', 'LOAD_FAILED'));
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  promptUnsavedChanges(): Promise<'save' | 'discard' | 'cancel'> {
    return Promise.resolve(confirm(this.text('DISCARD_CONFIRM')) ? 'discard' : 'cancel');
  }

  @HostListener('window:beforeunload', ['$event'])
  protected beforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) {
      event.preventDefault();
    }
  }

  protected async load(): Promise<void> {
    this.failed.set(false);
    try {
      this.show(await firstValueFrom(this.api.get()), false);
    } catch {
      this.failed.set(true);
    }
  }

  protected openTab(tab: string): void {
    this.tab.set(tab);
    this.select(null);
  }

  protected select(id: string | null): void {
    this.selectedId.set(id);
    this.pendingTarget.set(null);
  }

  protected add(kind: MenuItemKind, parentId: string | null = null): void {
    const content = { ...EMPTY_CONTENT, kind, ...(kind === 'Brands' ? { labelEn: 'Brands', labelAr: 'البراندات' } : { labelEn: 'New item', labelAr: 'عنصر جديد' }) };
    const item: MenuItem = { id: crypto.randomUUID(), tab: this.tab(), parentId, content };
    this.change([...this.items(), item]);
    this.select(item.id);
  }

  protected canHold = canHold;

  protected move(id: string, by: -1 | 1): void {
    this.change(moveItem(this.items(), id, by));
  }

  protected placeUnder(parentId: string | null): void {
    this.change(placeUnder(this.items(), this.selectedId()!, parentId));
  }

  protected remove(item: MenuItem): void {
    if (confirm(this.text('REMOVE_CONFIRM', { name: this.nameOf(item) }))) {
      this.change(removeItem(this.items(), item.id));
      this.select(null);
    }
  }

  protected patch(patch: Partial<MenuItemContent>, id = this.selectedId()): void {
    this.change(this.items().map((i) => (i.id === id ? { ...i, content: { ...i.content, ...patch } } : i)));
  }

  protected setTarget(target: Target): void {
    this.patch({ categoryId: null, filters: null, url: null, opensTab: null });
    this.pendingTarget.set(target);
  }

  protected setFilter(key: string, values: readonly string[] | null): void {
    const { [key]: _, ...others } = this.selected()?.content.filters ?? {};
    const filters = values ? { ...others, [key]: values } : others;
    this.pendingTarget.set('category');
    this.patch({ filters: Object.keys(filters).length ? filters : null });
  }

  protected valueChoices(key: string): readonly { value: string; label: string }[] {
    const values = this.filters().find((f) => f.key === key)?.values ?? [];
    return values.map((v) => ({ value: v.value, label: this.arabic() ? v.labelAr || v.labelEn : v.labelEn }));
  }

  protected filterName(key: string): string {
    return this.filterChoices().find((f) => f.key === key)?.label ?? key;
  }

  protected nameOf(item: MenuItem): string {
    const { labelEn, labelAr, categoryId } = item.content;
    const own = this.arabic() ? labelAr || labelEn : labelEn || labelAr;
    return own || (categoryId && this.categoryNames().get(categoryId)) || this.text('UNNAMED');
  }

  protected async loadApproved(): Promise<void> {
    if (this.items().length && !confirm(this.text('APPROVED_CONFIRM'))) {
      return;
    }

    this.busy.set(true);
    try {
      const approved = await firstValueFrom(this.api.approved());
      // It replaces the draft only; saving still answers to the version that was opened.
      this.show({ ...approved, version: this.editor()?.version ?? approved.version }, true);
      this.toast('info', 'APPROVED_LOADED');
    } catch {
      this.toast('error', 'LOAD_FAILED');
    } finally {
      this.busy.set(false);
    }
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    clearTimeout(this.previewTimer);
    this.latest += 1;
    try {
      this.show(await firstValueFrom(this.api.save(this.editor()!.version, this.items().map(cleaned))), false);
      this.toast('success', 'SAVED');
    } catch (error) {
      const changed = error instanceof ApiError && error.status === 409;
      this.invalid.set(changed ? this.text('CHANGED_MEANWHILE') : error instanceof ApiError ? error.message : null);
      this.toast('error', 'SAVE_FAILED');
    } finally {
      this.busy.set(false);
    }
  }

  protected async discard(): Promise<void> {
    if (confirm(this.text('DISCARD_CONFIRM'))) {
      clearTimeout(this.previewTimer);
      this.latest += 1;
      await this.load();
    }
  }

  /** A `datetime-local` input speaks local time; the server keeps UTC. */
  protected toLocal(iso: string | null): string {
    if (!iso) {
      return '';
    }

    const date = new Date(iso);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }

  protected toUtc(value: string): string | null {
    return value ? new Date(value).toISOString() : null;
  }

  private show(editor: MenuEditor, dirty: boolean): void {
    this.editor.set(editor);
    this.items.set(editor.items);
    this.dirty.set(dirty);
    this.invalid.set(null);
    this.pendingTarget.set(null);
    if (!editor.items.some((i) => i.id === this.selectedId())) {
      this.selectedId.set(null);
    }
  }

  private change(items: readonly MenuItem[]): void {
    if (items === this.items()) {
      return;
    }

    this.items.set(items);
    this.dirty.set(true);
    clearTimeout(this.previewTimer);
    this.previewTimer = setTimeout(() => void this.refreshPreview(), PREVIEW_AFTER_MS);
  }

  private async refreshPreview(): Promise<void> {
    const request = ++this.latest;
    try {
      const seen = await firstValueFrom(this.api.preview(this.items().map(cleaned)));
      if (request === this.latest) {
        this.editor.update((editor) => ({ ...seen, version: editor!.version }));
        this.invalid.set(null);
      }
    } catch (error) {
      if (request === this.latest) {
        this.invalid.set(error instanceof ApiError ? error.message : this.text('PREVIEW_FAILED'));
      }
    }
  }

  private arabic(): boolean {
    return this.translate.getCurrentLang() === 'ar';
  }

  private text(key: string, params?: object): string {
    return this.translate.instant(`ADMIN.STORE_MENU.${key}`, params) as string;
  }

  private toast(severity: 'success' | 'info' | 'error', key: string): void {
    this.messages.add({ severity, summary: this.text(key), life: 5000 });
  }
}

/** A filter picked without a value yet is not a choice. */
function cleaned(item: MenuItem): MenuItem {
  const filters = Object.fromEntries(Object.entries(item.content.filters ?? {}).filter(([, values]) => values.length));
  return { ...item, content: { ...item.content, filters: Object.keys(filters).length ? filters : null } };
}
