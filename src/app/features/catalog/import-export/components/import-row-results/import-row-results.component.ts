import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { firstValueFrom } from 'rxjs';

import { AdminStatusBadgeComponent, AdminStatusTone } from '../../../../../shared/components/admin';
import { CATALOG_IMPORT_OUTCOMES, CatalogImportOutcome, CatalogImportRowsDto } from '../../models/import-export.model';
import { CatalogImportExportApiService } from '../../services/catalog-import-export-api.service';

const TONES: Record<CatalogImportOutcome, AdminStatusTone> = {
  Created: 'success', Updated: 'info', Moved: 'info', Replaced: 'warning', Removed: 'danger', Unchanged: 'neutral', Skipped: 'neutral', Failed: 'danger', NotIncluded: 'neutral',
};

/** What a finished import did with every row of the file, and what each record is called in the catalog now. */
@Component({
  selector: 'app-import-row-results',
  standalone: true,
  imports: [RouterLink, TranslatePipe, TableModule, AdminStatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (failed()) {
      <p class="rows__note" role="alert">{{ 'ADMIN.CATALOG_IMPORT.ROWS.FAILED' | translate }}</p>
    } @else if (page(); as result) {
      <h4 class="rows__title">{{ 'ADMIN.CATALOG_IMPORT.ROWS.TITLE' | translate }}</h4>
      @if (total() === 0) {
        <p class="rows__note">{{ 'ADMIN.CATALOG_IMPORT.ROWS.NONE' | translate }}</p>
      } @else {
        <div class="rows__chips">
          <button type="button" class="rows__chip" [class.is-active]="!outcome()" [attr.aria-pressed]="!outcome()" (click)="show(null)">
            {{ 'ADMIN.CATALOG_IMPORT.ROWS.ALL' | translate: { count: total() } }}
          </button>
          @for (kind of kinds(); track kind) {
            <button type="button" class="rows__chip" [attr.data-outcome]="kind" [class.is-active]="outcome() === kind" [attr.aria-pressed]="outcome() === kind" (click)="show(kind)">
              {{ 'ADMIN.CATALOG_IMPORT.ROWS.CHIP' | translate: { outcome: ('ADMIN.CATALOG_IMPORT.OUTCOME.' + kind | translate), count: result.counts[kind] } }}
            </button>
          }
        </div>
        <p-table
          [value]="[...result.items]"
          [lazy]="true"
          [lazyLoadOnInit]="false"
          [paginator]="result.totalCount > size"
          [rows]="size"
          [first]="first()"
          [totalRecords]="result.totalCount"
          [scrollable]="true"
          (onLazyLoad)="turn($event)"
        >
          <ng-template #header>
            <tr>
              <th>{{ 'ADMIN.CATALOG_IMPORT.COL.ROW' | translate }}</th>
              <th>{{ 'ADMIN.CATALOG_IMPORT.COL.ENTITY' | translate }}</th>
              <th>{{ 'ADMIN.CATALOG_IMPORT.COL.LABEL' | translate }}</th>
              <th>{{ 'ADMIN.CATALOG_IMPORT.COL.RESULT' | translate }}</th>
              <th>{{ 'ADMIN.CATALOG_IMPORT.COL.REFERENCE' | translate }}</th>
              <th>{{ 'ADMIN.CATALOG_IMPORT.COL.NOTES' | translate }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.rowNumber || '—' }}</td>
              <td>{{ 'ADMIN.CATALOG_IMPORT.ENTITY.' + row.entityType | translate }}</td>
              <td><bdi>{{ row.label }}</bdi></td>
              <td><app-admin-status-badge [label]="'ADMIN.CATALOG_IMPORT.OUTCOME.' + row.outcome | translate" [tone]="tone(row.outcome)" /></td>
              <td>
                @if (row.productId && row.reference) {
                  <a [routerLink]="['/admin/products', row.productId, 'edit']"><bdi>{{ row.reference }}</bdi></a>
                } @else {
                  <bdi>{{ row.reference || '—' }}</bdi>
                }
              </td>
              <td><span dir="auto">{{ row.messages.join(' ') }}</span></td>
            </tr>
          </ng-template>
        </p-table>
      }
    }
  `,
  styles: `
    .rows__title { margin: 1rem 0 0.5rem; }
    .rows__note { color: var(--admin-text-secondary); }
    .rows__chips { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; }
    .rows__chip {
      padding: 0.375rem 0.875rem;
      border: 1px solid var(--admin-border-default);
      border-radius: 9999px;
      background: var(--admin-bg-elevated);
      color: var(--admin-text-secondary);
      font-weight: 600;
      font-size: var(--admin-type-caption, 0.8125rem);
      cursor: pointer;
    }
    .rows__chip.is-active { background: var(--admin-accent-green); border-color: var(--admin-accent-green); color: #fff; }
  `,
})
export class ImportRowResultsComponent {
  private readonly api = inject(CatalogImportExportApiService);
  private request = 0;

  readonly jobId = input.required<string>();

  protected readonly size = 20;
  protected readonly outcome = signal<CatalogImportOutcome | null>(null);
  protected readonly first = signal(0);
  protected readonly page = signal<CatalogImportRowsDto | null>(null);
  protected readonly failed = signal(false);
  protected readonly kinds = computed(() => CATALOG_IMPORT_OUTCOMES.filter((kind) => !!this.page()?.counts[kind]));
  protected readonly total = computed(() => Object.values(this.page()?.counts ?? {}).reduce((sum, count) => sum + count, 0));

  constructor() {
    effect(() => {
      this.jobId();
      this.page.set(null);
      this.outcome.set(null);
      this.first.set(0);
      // What load() reads must not start this again: choosing an outcome would be undone at once.
      untracked(() => void this.load());
    });
  }

  protected tone(outcome: CatalogImportOutcome): AdminStatusTone {
    return TONES[outcome];
  }

  protected show(outcome: CatalogImportOutcome | null): void {
    this.outcome.set(outcome);
    this.first.set(0);
    void this.load();
  }

  protected turn(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    void this.load();
  }

  private async load(): Promise<void> {
    const request = ++this.request;
    this.failed.set(false);
    try {
      const page = await firstValueFrom(this.api.getImportRows(this.jobId(), this.outcome(), this.first() / this.size + 1, this.size));
      if (request === this.request) {
        this.page.set(page);
      }
    } catch {
      if (request === this.request) {
        this.failed.set(true);
      }
    }
  }
}
