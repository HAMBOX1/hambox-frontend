import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { firstValueFrom } from 'rxjs';

import {
  AdminDataTableShellComponent,
  AdminEmptyStateComponent,
  AdminErrorAlertComponent,
  AdminIconButtonComponent,
  AdminPageHeaderComponent,
  AdminSearchBarComponent,
  AdminStatusBadgeComponent,
  AdminStatusTone,
  AdminToolbarComponent,
} from '../../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../../shared/components/admin/admin-breadcrumb.helpers';
import { PagedResult } from '../../../import-export/models/import-export.model';
import { extractErrorDetail } from '../../../import-export/services/catalog-import-export.facade';
import { CatalogHistoryApiService } from '../../catalog-history-api.service';
import { CatalogOperationDto, CatalogOperationSource, nameOf } from '../../catalog-history.model';

const SEARCH_DEBOUNCE_MS = 400;
const SOURCES: readonly CatalogOperationSource[] = ['Manual', 'Bulk', 'Import', 'Restore', 'System'];
const SOURCE_TONES: Record<CatalogOperationSource, AdminStatusTone> = {
  Manual: 'neutral',
  Bulk: 'warning',
  Import: 'info',
  Restore: 'success',
  System: 'neutral',
};

@Component({
  selector: 'app-catalog-history-page',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    TranslatePipe,
    SelectModule,
    TableModule,
    AdminDataTableShellComponent,
    AdminEmptyStateComponent,
    AdminErrorAlertComponent,
    AdminIconButtonComponent,
    AdminPageHeaderComponent,
    AdminSearchBarComponent,
    AdminStatusBadgeComponent,
    AdminToolbarComponent,
  ],
  templateUrl: './catalog-history-page.component.html',
  styleUrl: './catalog-history-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogHistoryPageComponent implements OnDestroy {
  private readonly api = inject(CatalogHistoryApiService);
  private readonly translate = inject(TranslateService);
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private request = 0;

  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.NAV.CHANGE_HISTORY' });

  /** Set when the page was opened for one import, or for one product or category. */
  protected readonly jobId = signal(this.query.get('job') ?? undefined);
  protected readonly recordId = signal(this.query.get('record') ?? undefined);
  protected readonly search = signal('');
  protected readonly source = signal<string | undefined>(undefined);
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = signal(20);

  protected readonly result = signal<PagedResult<CatalogOperationDto> | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = computed(() => [...(this.result()?.items ?? [])]);
  protected readonly first = computed(() => (this.page() - 1) * this.pageSize());
  protected readonly filtered = computed(
    () => !!(this.search().trim() || this.source() || this.from() || this.to() || this.jobId() || this.recordId()),
  );

  protected sourceOptions(): { label: string; value: string | undefined }[] {
    return [
      { label: this.translate.instant('ADMIN.CATALOG_HISTORY.ALL_SOURCES'), value: undefined },
      ...SOURCES.map((s) => ({ label: this.translate.instant(`ADMIN.CATALOG_HISTORY.SOURCES.${s}`), value: s })),
    ];
  }

  ngOnDestroy(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
  }

  protected tone(operation: CatalogOperationDto): AdminStatusTone {
    return SOURCE_TONES[operation.source];
  }

  protected name(operation: CatalogOperationDto): string {
    return nameOf('NAMES', operation.name, (k, p) => this.translate.instant(k, p));
  }

  protected onSearch(term: string): void {
    this.search.set(term);
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(() => this.reload(1), SEARCH_DEBOUNCE_MS);
  }

  protected onPage(event: TableLazyLoadEvent): void {
    const rows = event.rows ?? this.pageSize();
    this.pageSize.set(rows);
    void this.reload(Math.floor((event.first ?? 0) / rows) + 1);
  }

  protected showAll(): void {
    this.jobId.set(undefined);
    this.recordId.set(undefined);
    void this.reload(1);
  }

  protected async reload(page = this.page()): Promise<void> {
    this.page.set(page);
    this.loading.set(true);
    this.error.set(null);
    const request = ++this.request;
    try {
      const result = await firstValueFrom(
        this.api.list({
          source: this.source(),
          search: this.search().trim(),
          packageJobId: this.jobId(),
          rootId: this.recordId(),
          from: this.from() ? new Date(`${this.from()}T00:00:00`).toISOString() : undefined,
          to: this.to() ? dayAfter(this.to()) : undefined,
          page,
          pageSize: this.pageSize(),
        }),
      );
      if (request === this.request) {
        this.result.set(result);
      }
    } catch (error) {
      if (request === this.request) {
        this.error.set(extractErrorDetail(error, this.translate.instant('ADMIN.CATALOG_HISTORY.LOAD_FAILED')));
      }
    } finally {
      if (request === this.request) {
        this.loading.set(false);
      }
    }
  }
}

/** "To" includes the whole chosen day, in the admin's own time zone. */
function dayAfter(day: string): string {
  const date = new Date(`${day}T00:00:00`);
  date.setDate(date.getDate() + 1);
  return date.toISOString();
}
