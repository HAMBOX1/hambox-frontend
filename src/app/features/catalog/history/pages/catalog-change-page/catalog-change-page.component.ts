import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { PaginatorModule } from 'primeng/paginator';
import { firstValueFrom } from 'rxjs';

import { PERMISSIONS } from '../../../../../core/permissions/permission.constants';
import {
  AdminErrorAlertComponent,
  AdminLoadingSkeletonComponent,
  AdminPageHeaderComponent,
  AdminSectionCardComponent,
  AdminStatusBadgeComponent,
  AdminStatusTone,
} from '../../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../../shared/components/admin/admin-breadcrumb.helpers';
import { HasPermissionDirective } from '../../../../../shared/directives/has-permission.directive';
import { PagedResult } from '../../../import-export/models/import-export.model';
import { extractErrorDetail } from '../../../import-export/services/catalog-import-export.facade';
import { CatalogHistoryApiService } from '../../catalog-history-api.service';
import {
  CatalogChangeDto,
  CatalogChangeKind,
  CatalogOperationDto,
  CatalogRestoreAction,
  CatalogRestorePlanDto,
  CatalogRestoreRunDto,
  CatalogRestoreScope,
  explainReason,
  nameOf,
} from '../../catalog-history.model';

const PAGE_SIZE = 50;
const POLL_MS = 1500;

interface ChangedRecord {
  readonly key: string;
  readonly type: string;
  readonly label: string;
  readonly changes: readonly CatalogChangeDto[];
}

@Component({
  selector: 'app-catalog-change-page',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    TranslatePipe,
    ButtonModule,
    DialogModule,
    PaginatorModule,
    HasPermissionDirective,
    AdminErrorAlertComponent,
    AdminLoadingSkeletonComponent,
    AdminPageHeaderComponent,
    AdminSectionCardComponent,
    AdminStatusBadgeComponent,
  ],
  templateUrl: './catalog-change-page.component.html',
  styleUrls: ['../catalog-history-page/catalog-history-page.component.scss', './catalog-change-page.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogChangePageComponent {
  private readonly api = inject(CatalogHistoryApiService);
  private readonly translate = inject(TranslateService);
  private destroyed = false;
  private request = 0;

  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });

  protected readonly id = computed(() => this.params().get('id') ?? '');

  protected readonly permissions = PERMISSIONS;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly breadcrumbs = adminBreadcrumbs(
    { label: 'ADMIN.NAV.CHANGE_HISTORY', route: '/admin/catalog-history' },
    { label: 'ADMIN.CATALOG_HISTORY.DETAILS' },
  );
  protected readonly kindTones: Record<CatalogChangeKind, AdminStatusTone> = { Created: 'success', Updated: 'info', Deleted: 'danger' };
  protected readonly actionTones: Record<CatalogRestoreAction, AdminStatusTone> = {
    Update: 'info',
    Remove: 'warning',
    BringBack: 'success',
    Nothing: 'neutral',
    Blocked: 'danger',
  };

  protected readonly operation = signal<CatalogOperationDto | null>(null);
  protected readonly changes = signal<PagedResult<CatalogChangeDto> | null>(null);
  protected readonly first = signal(0);
  protected readonly error = signal<string | null>(null);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());

  protected readonly dialogOpen = signal(false);
  protected readonly scope = signal<CatalogRestoreScope>('Operation');
  protected readonly skipBlocked = signal(false);
  protected readonly plan = signal<CatalogRestorePlanDto | null>(null);
  protected readonly checking = signal(false);
  protected readonly running = signal(false);
  protected readonly restoreError = signal<string | null>(null);
  protected readonly run = signal<CatalogRestoreRunDto | null>(null);

  /** The changes of this page under the product, category or filter they belong to. */
  protected readonly records = computed<ChangedRecord[]>(() => {
    const groups = new Map<string, CatalogChangeDto[]>();
    for (const change of this.changes()?.items ?? []) {
      const key = `${change.rootType}:${change.rootId}`;
      groups.set(key, [...(groups.get(key) ?? []), change]);
    }
    return [...groups].map(([key, changes]) => ({ key, type: changes[0].rootType, label: changes[0].rootLabel, changes }));
  });

  protected readonly canRun = computed(() => {
    const plan = this.plan();
    return !!plan && !this.checking() && !this.running() && plan.restoreCount > 0 && (plan.blockedCount === 0 || this.skipBlocked());
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
    // The link to the restore's own record opens this same page with another id.
    effect(() => {
      this.id();
      untracked(() => {
        this.operation.set(null);
        this.changes.set(null);
        this.selected.set(new Set());
        this.dialogOpen.set(false);
        void this.load(0);
      });
    });
  }

  protected readonly t = (key: string, params?: Record<string, string>): string => this.translate.instant(key, params);

  protected operationName(operation: CatalogOperationDto): string {
    return nameOf('NAMES', operation.name, this.t);
  }

  protected recordType(type: string): string {
    return nameOf('RECORDS', type, this.t);
  }

  protected field(name: string): string {
    return nameOf('FIELDS', name, this.t);
  }

  protected value(value: string | null): string {
    const shown = value === null || value === '' ? '—' : value;
    return shown === 'true' ? this.t('ADMIN.CATALOG_HISTORY.YES') : shown === 'false' ? this.t('ADMIN.CATALOG_HISTORY.NO') : shown;
  }

  protected reason(reason: string): string {
    return explainReason(reason, this.t);
  }

  protected toggle(key: string): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });
  }

  protected async load(first = this.first()): Promise<void> {
    this.first.set(first);
    this.error.set(null);
    const id = this.id();
    const request = ++this.request;
    try {
      const [operation, changes] = await Promise.all([
        firstValueFrom(this.api.get(id)),
        firstValueFrom(this.api.changes(id, first / PAGE_SIZE + 1, PAGE_SIZE)),
      ]);
      if (request === this.request) {
        this.operation.set(operation);
        this.changes.set(changes);
      }
    } catch (error) {
      if (request === this.request) {
        this.error.set(extractErrorDetail(error, this.t('ADMIN.CATALOG_HISTORY.LOAD_FAILED')));
      }
    }
  }

  protected open(): void {
    this.scope.set('Operation');
    this.skipBlocked.set(false);
    this.run.set(null);
    this.dialogOpen.set(true);
    void this.check();
  }

  protected setScope(scope: CatalogRestoreScope): void {
    this.scope.set(scope);
    this.skipBlocked.set(false);
    void this.check();
  }

  /** Asks the server what the restore would do. Nothing is changed. */
  protected async check(): Promise<void> {
    const scope = this.scope();
    this.plan.set(null);
    this.restoreError.set(null);
    this.checking.set(true);
    try {
      const plan = await firstValueFrom(this.api.preview(this.id(), this.body()));
      if (scope === this.scope()) {
        this.plan.set(plan);
      }
    } catch (error) {
      if (scope === this.scope()) {
        this.restoreError.set(extractErrorDetail(error, this.t('ADMIN.CATALOG_HISTORY.CHECK_FAILED')));
      }
    } finally {
      if (scope === this.scope()) {
        this.checking.set(false);
      }
    }
  }

  protected async restore(): Promise<void> {
    const plan = this.plan();
    if (!plan || !this.canRun()) {
      return;
    }
    this.running.set(true);
    this.restoreError.set(null);
    try {
      const runId = await firstValueFrom(this.api.restore(this.id(), { ...this.body(), fingerprint: plan.fingerprint }));
      let run = await firstValueFrom(this.api.run(runId));
      while (!this.destroyed && (run.status === 'Queued' || run.status === 'Running')) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        run = await firstValueFrom(this.api.run(runId));
      }
      if (run.status === 'Failed') {
        this.plan.set(null);
        this.restoreError.set(this.reason(run.error ?? this.t('ADMIN.CATALOG_HISTORY.RESTORE_FAILED')));
      } else {
        this.run.set(run);
        void this.load();
      }
    } catch (error) {
      // The run may still finish on the server, so this does not say that nothing happened.
      this.plan.set(null);
      this.restoreError.set(extractErrorDetail(error, this.t('ADMIN.CATALOG_HISTORY.RESTORE_UNKNOWN')));
    } finally {
      this.running.set(false);
    }
  }

  private body() {
    const roots = [...this.selected()];
    return { scope: this.scope(), skipBlocked: this.skipBlocked(), ...(roots.length ? { roots } : {}) };
  }
}
