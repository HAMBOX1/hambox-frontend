import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Observable, firstValueFrom } from 'rxjs';

import { PERMISSIONS } from '../../../core/permissions/permission.constants';
import { PermissionService } from '../../../core/permissions/permission.service';
import {
  AdminConfirmDialogComponent,
  AdminEmptyStateComponent,
  AdminErrorAlertComponent,
  AdminPageHeaderComponent,
  AdminSectionCardComponent,
  AdminStatusBadgeComponent,
  AdminStatusTone,
  CategoryPickerComponent,
} from '../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../shared/components/admin/admin-breadcrumb.helpers';
import { downloadBlob } from '../../admin/analytics/utils/analytics-download.util';
import { humanize } from '../history/catalog-history.model';
import { errorCode, extractErrorDetail } from '../import-export/services/catalog-import-export.facade';
import { CollectionApiService } from '../services/collection-api.service';
import { FilterDefinition, FilterLibraryApiService } from '../services/filter-library-api.service';
import {
  BULK_EDIT_FIELDS,
  BulkEditAction,
  BulkEditDraft,
  BulkEditPlan,
  BulkEditRequest,
  BulkEditRow,
  BulkEditRowState,
  BulkEditRun,
  BulkEditScope,
  actionsFor,
  canRound,
  controlOf,
  fieldRule,
  isComplete,
  toChange,
} from './bulk-edit.model';
import { BulkEditService } from './bulk-edit.service';

const POLL_MS = 1500;
const KEY = 'ADMIN.CATALOG_BULK_EDIT';

@Component({
  selector: 'app-bulk-edit-page',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    TranslatePipe,
    ButtonModule,
    InputNumberModule,
    InputTextModule,
    MultiSelectModule,
    SelectModule,
    TextareaModule,
    AdminConfirmDialogComponent,
    AdminEmptyStateComponent,
    AdminErrorAlertComponent,
    AdminPageHeaderComponent,
    AdminSectionCardComponent,
    AdminStatusBadgeComponent,
    CategoryPickerComponent,
  ],
  templateUrl: './bulk-edit-page.component.html',
  styleUrl: './bulk-edit-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BulkEditPageComponent {
  private readonly api = inject(BulkEditService);
  private readonly permissionService = inject(PermissionService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private destroyed = false;
  private uid = 0;
  private request = 0;

  protected readonly target = this.api.target;
  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.NAV.PRODUCTS', route: '/admin/products' }, { label: `${KEY}.TITLE` });
  protected readonly stateTones: Record<BulkEditRowState, AdminStatusTone> = { Blocked: 'danger', Changed: 'info', Skipped: 'warning', Unchanged: 'neutral' };
  protected readonly modes = ['ManualOnly', 'ManualFirst', 'SupplierFirst', 'SupplierOnly', 'ChatDelivery', 'Disabled'];
  protected readonly roundings = ['Cents', 'Whole', 'Ends99'];
  protected readonly canRound = canRound;
  protected readonly controlOf = controlOf;
  protected readonly isComplete = isComplete;

  protected readonly scope = signal<BulkEditScope>(this.target?.scope ?? 'Products');
  protected readonly includeArchived = signal(false);
  protected readonly skipBlocked = signal(false);
  protected readonly drafts = signal<readonly BulkEditDraft[]>([]);
  protected readonly collections = signal<readonly { id: string; name: string }[]>([]);
  protected readonly filters = signal<readonly FilterDefinition[]>([]);

  protected readonly plan = signal<BulkEditPlan | null>(null);
  protected readonly checking = signal(false);
  protected readonly running = signal(false);
  protected readonly confirming = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly run = signal<BulkEditRun | null>(null);

  protected readonly scopes = computed<BulkEditScope[]>(() => {
    const products = this.permissionService.hasPermission(PERMISSIONS.Catalog.Products.Edit);
    const variants = this.permissionService.hasPermission(PERMISSIONS.Catalog.Inventory.Edit);
    return this.target?.scope === 'Variants'
      ? variants ? ['Variants'] : []
      : [...(products ? (['Products'] as const) : []), ...(variants ? (['Variants'] as const) : []), ...(products && variants ? (['Both'] as const) : [])];
  });

  /** The fields that can still be added, under their headings. */
  protected readonly fieldGroups = computed(() => {
    const used = new Set(this.drafts().map((d) => d.field));
    const costs = this.permissionService.hasPermission(PERMISSIONS.Catalog.Inventory.ViewCosts);
    const groups = new Map<string, { value: string; label: string }[]>();
    for (const field of BULK_EDIT_FIELDS) {
      const hidden = (field.costs && !costs) || (used.has(field.id) && !field.repeats) || !actionsFor(field.id, this.scope()).length;
      // The margin sets the price, so the two can't be changed together.
      const clash = (field.id === 'margin' && used.has('price')) || (field.id === 'price' && used.has('margin'));
      if (!hidden && !clash) {
        groups.set(field.group, [...(groups.get(field.group) ?? []), { value: field.id, label: this.t(`${KEY}.FIELDS.${field.id}`) }]);
      }
    }
    return [...groups].map(([group, items]) => ({ label: this.t(`${KEY}.GROUPS.${group}`), items }));
  });

  protected readonly canCheck = computed(() => this.drafts().length > 0 && this.drafts().every(isComplete) && !this.checking() && !this.running());

  protected readonly changeCount = computed(() => (this.plan()?.changedCount ?? 0) + (this.plan()?.dependentCount ?? 0));

  protected readonly canRun = computed(() => {
    const plan = this.plan();
    return !!plan && !this.checking() && !this.running() && this.changeCount() > 0 && (plan.blockedCount === 0 || this.skipBlocked());
  });

  protected readonly canSeeHistory = this.permissionService.hasPermission(PERMISSIONS.Catalog.History.View);

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
    if (!this.target) {
      return;
    }
    if (!this.scopes().includes(this.scope()) && this.scopes().length) {
      this.scope.set(this.scopes()[0]);
    }
    const collections = inject(CollectionApiService);
    const filters = inject(FilterLibraryApiService);
    void this.loadChoices(collections.getCollections({ pageNumber: 1, pageSize: 200 }), (page) => this.collections.set(page.items ?? []));
    void this.loadChoices(filters.list(), (list) => this.filters.set(list));
  }

  protected readonly t = (key: string, params?: Record<string, string | number>): string => this.translate.instant(key, params);

  private async loadChoices<T>(source: Observable<T>, use: (value: T) => void): Promise<void> {
    try {
      use(await firstValueFrom(source));
    } catch (error) {
      this.error.set(extractErrorDetail(error, this.t(`${KEY}.CHOICES_FAILED`)));
    }
  }

  // ---------- the form ----------

  protected setScope(scope: BulkEditScope): void {
    this.scope.set(scope);
    this.drafts.update((drafts) =>
      drafts.flatMap((d) => {
        const actions = actionsFor(d.field, scope);
        return !actions.length ? [] : [actions.includes(d.action) ? d : { ...d, action: actions[0] }];
      }),
    );
    this.forget();
  }

  protected setIncludeArchived(value: boolean): void {
    this.includeArchived.set(value);
    this.forget();
  }

  protected add(field: string | null): void {
    if (!field) {
      return;
    }
    this.drafts.update((drafts) => [
      ...drafts,
      {
        uid: ++this.uid, field, action: actionsFor(field, this.scope())[0], amount: null, text: '', key: '',
        values: fieldRule(field).control === 'badge' ? ['', ''] : [], startsOn: '', endsOn: '', rounding: 'Cents',
      },
    ]);
    this.forget();
  }

  protected edit(uid: number, change: Partial<BulkEditDraft>): void {
    this.drafts.update((drafts) => drafts.map((d) => (d.uid === uid ? { ...d, ...change } : d)));
    this.forget();
  }

  protected remove(uid: number): void {
    this.drafts.update((drafts) => drafts.filter((d) => d.uid !== uid));
    this.forget();
  }

  protected actions(field: string): { value: BulkEditAction; label: string }[] {
    return actionsFor(field, this.scope()).map((value) => ({ value, label: this.actionLabel(field, value) }));
  }

  private actionLabel(field: string, action: BulkEditAction): string {
    // An old price sits above the price; the other two sit below it.
    const name = field === 'comparePrice' && action === 'PercentOff' ? 'PercentAbove' : field !== 'price' && action === 'Inherit' ? 'InheritValue' : action;
    return this.t(`${KEY}.ACTIONS.${name}`);
  }

  protected options(group: 'MODES' | 'ROUNDING', values: readonly string[]): { value: string; label: string }[] {
    return values.map((value) => ({ value, label: this.t(`${KEY}.${group}.${value}`) }));
  }

  protected filterValues(key: string): { value: string; label: string }[] {
    return (this.filters().find((f) => f.key === key)?.values ?? []).map((v) => ({ value: v.value, label: v.labelEn }));
  }

  protected isMultiFilter(draft: BulkEditDraft): boolean {
    return draft.action === 'Remove' || (this.filters().find((f) => f.key === draft.key)?.isMultiSelect ?? true);
  }

  protected setBadge(draft: BulkEditDraft, index: number, text: string): void {
    this.edit(draft.uid, { values: draft.values.map((v, i) => (i === index ? text : v)) });
  }

  // ---------- the preview ----------

  /** A preview belongs to the form it was made from; after any edit it says nothing. */
  private forget(): void {
    this.request++;
    this.plan.set(null);
    this.checking.set(false);
    this.skipBlocked.set(false);
    this.error.set(null);
  }

  private body(): BulkEditRequest {
    return {
      selection: this.target!.selection,
      scope: this.scope(),
      changes: this.drafts().map(toChange),
      includeArchived: this.includeArchived(),
      skipBlocked: this.skipBlocked(),
    };
  }

  /** Asks the server what the edit would do. Nothing is changed. */
  protected async check(): Promise<void> {
    if (!this.canCheck()) {
      return;
    }
    this.forget();
    const request = this.request;
    this.checking.set(true);
    try {
      const plan = await firstValueFrom(this.api.preview(this.body()));
      if (request === this.request) {
        this.plan.set(plan);
      }
    } catch (error) {
      if (request === this.request) {
        this.error.set(this.explain(error, `${KEY}.CHECK_FAILED`));
      }
    } finally {
      if (request === this.request) {
        this.checking.set(false);
      }
    }
  }

  protected ask(): void {
    if (!this.canRun()) {
      return;
    }
    if (this.plan()!.liveCount > 0 || this.drafts().some((d) => d.action === 'Archive')) {
      this.confirming.set(true);
    } else {
      void this.start();
    }
  }

  protected async start(): Promise<void> {
    this.confirming.set(false);
    const plan = this.plan();
    if (!plan || !this.canRun()) {
      return;
    }
    this.running.set(true);
    this.error.set(null);
    let runId: string | null = null;
    try {
      runId = await firstValueFrom(this.api.start(this.body(), plan.fingerprint));
      let run = await firstValueFrom(this.api.run(runId));
      while (!this.destroyed && (run.status === 'Queued' || run.status === 'Running')) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        run = await firstValueFrom(this.api.run(runId));
      }
      if (run.status === 'Failed') {
        this.plan.set(null);
        this.error.set(this.failure(run.error));
      } else {
        this.run.set(run);
      }
    } catch (error) {
      // Once it was accepted it may still finish on the server, so this does not say that nothing happened.
      this.plan.set(null);
      this.error.set(runId ? this.t(`${KEY}.UNKNOWN`) : this.explain(error, `${KEY}.FAILED`));
    } finally {
      this.running.set(false);
    }
  }

  /** Same products, new edit. */
  protected again(): void {
    this.run.set(null);
    this.drafts.set([]);
    this.forget();
  }

  protected back(): void {
    void this.router.navigateByUrl(this.target?.returnUrl ?? '/admin/products');
  }

  protected async download(what: 'preview' | 'report'): Promise<void> {
    try {
      const source = what === 'preview' ? this.api.previewFile(this.body()) : this.api.report(this.run()!.id);
      downloadBlob(await firstValueFrom(source), `bulk-edit-${what}.csv`);
    } catch {
      this.error.set(this.t(`${KEY}.DOWNLOAD_FAILED`));
    }
  }

  // ---------- words ----------

  /** Translated by its code where there is a translation; what is wrong with one value comes as the server says it. */
  private explain(error: unknown, fallback: string): string {
    const code = errorCode(error).replace('BulkEdit.', '');
    const key = `${KEY}.ERRORS.${code}`;
    const text = code ? this.t(key) : key;
    return text === key ? extractErrorDetail(error, this.t(fallback)) : text;
  }

  private failure(error: string | null): string {
    return error?.includes('Check it again') ? this.t(`${KEY}.ERRORS.Stale`) : (error ?? this.t(`${KEY}.FAILED`));
  }

  protected note(note: BulkEditRow['notes'][number]): string {
    const key = `${KEY}.NOTES.${note.code}`;
    const text = this.t(key, Object.fromEntries(note.args.map((value, i) => [`p${i}`, value])));
    return text === key ? note.text : text;
  }

  protected fieldName(name: string): string {
    for (const group of ['FIELDS', 'RECORDS']) {
      const key = `ADMIN.CATALOG_HISTORY.${group}.${name}`;
      const text = this.t(key);
      if (text !== key) {
        return text;
      }
    }
    return humanize(name);
  }

  protected value(value: string | null): string {
    const shown = value === null || value === '' ? '—' : value;
    return shown === 'true' ? this.t('ADMIN.CATALOG_HISTORY.YES') : shown === 'false' ? this.t('ADMIN.CATALOG_HISTORY.NO') : shown;
  }
}
