import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { firstValueFrom } from 'rxjs';

import { ApiClientService } from '../../../../../core/api/api-client.service';
import { ApiError } from '../../../../../core/models/api-error.model';
import { AdminPageHeaderComponent } from '../../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../../shared/components/admin/admin-breadcrumb.helpers';
import { PagedResult } from '../../../../catalog/models/category.model';

interface ImportReport {
  readonly committed: boolean;
  readonly newCustomers: number;
  readonly alreadyImported: number;
  readonly newOrders: number;
  readonly ordersAlreadyImported: number;
  readonly totalPromisedStars: number;
  readonly issues: readonly { sheet: string; row: number; key: string; reason: string }[];
}

interface ArchiveRecord {
  readonly id: string;
  readonly legacyId: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly name: string | null;
  readonly promisedStars: number;
  readonly status: 'Unlinked' | 'Linked';
  readonly linkedUserId: string | null;
  readonly linkedOnUtc: string | null;
}

const BASE = '/api/v1/admin/customer-archive';

/**
 * Old-archive import: upload an .xlsx (customers sheet + optional "Orders" sheet) or .csv, check the reconciliation report,
 * then import. Re-running the same file changes nothing. Records stay unlinked until the real customer is verified.
 */
@Component({
  selector: 'app-archive-import-page',
  standalone: true,
  imports: [FormsModule, ButtonModule, AdminPageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="admin-page archive">
      <app-admin-page-header
        title="Old archive import"
        subtitle="Bring over customers and orders from the previous HAMBOX archive. Preview first; importing the same file twice never duplicates anything."
        [breadcrumbs]="breadcrumbs"
      />

      <div class="archive__panel">
        <p class="archive__hint">
          Columns are matched by name: <code>CustomerId</code>, <code>Email</code>, <code>Phone</code>, <code>Name</code>, <code>RegisteredOn</code>,
          <code>PromisedStars</code>. Orders go on a second sheet named <code>Orders</code> (<code>OrderId</code>, <code>CustomerId</code>,
          <code>Total</code>, <code>Currency</code>, <code>Status</code>, <code>Date</code>). Stars are only carried over when the old programme
          documented them; no new historical points are created.
        </p>
        <input type="file" accept=".xlsx,.csv" (change)="onFile($event)" aria-label="Archive file" />
        <div class="archive__actions">
          <button pButton type="button" label="Preview" icon="pi pi-eye" severity="secondary" [disabled]="!file() || busy()" (click)="run(false)"></button>
          <button pButton type="button" label="Import" icon="pi pi-upload" [disabled]="!previewed() || busy()" (click)="run(true)"></button>
        </div>
        @if (error(); as message) {
          <p class="archive__error" role="alert">{{ message }}</p>
        }
      </div>

      @if (report(); as r) {
        <div class="archive__panel" role="status">
          <h3>{{ r.committed ? 'Imported' : 'Preview (nothing saved yet)' }}</h3>
          <ul>
            <li>{{ r.newCustomers }} new customers · {{ r.alreadyImported }} already in the archive</li>
            <li>{{ r.newOrders }} new orders · {{ r.ordersAlreadyImported }} already in the archive</li>
            <li>{{ r.totalPromisedStars }} promised Stars would be credited once their owners are verified</li>
          </ul>
          @if (r.issues.length > 0) {
            <h4>{{ r.issues.length }} to review</h4>
            <table class="archive__table">
              <thead><tr><th>Sheet</th><th>Row</th><th>Key</th><th>Issue</th></tr></thead>
              <tbody>
                @for (issue of r.issues; track $index) {
                  <tr><td>{{ issue.sheet }}</td><td>{{ issue.row }}</td><td>{{ issue.key }}</td><td>{{ issue.reason }}</td></tr>
                }
              </tbody>
            </table>
          }
        </div>
      }

      <div class="archive__panel">
        <h3>Archive records</h3>
        <form class="archive__filters" (submit)="$event.preventDefault(); loadRecords()">
          <input type="search" placeholder="Search id, email or name" [(ngModel)]="search" name="search" />
          <select [(ngModel)]="statusFilter" name="status" aria-label="Status" (ngModelChange)="loadRecords()">
            <option value="">All</option>
            <option value="Unlinked">Not linked yet</option>
            <option value="Linked">Linked</option>
          </select>
          <button pButton type="submit" label="Search" icon="pi pi-search"></button>
        </form>
        <table class="archive__table">
          <thead><tr><th>Old ID</th><th>Customer</th><th>Stars</th><th>Status</th><th></th></tr></thead>
          <tbody>
            @for (r of records(); track r.id) {
              <tr>
                <td>{{ r.legacyId }}</td>
                <td>{{ r.name ?? '—' }}<span class="archive__sub">{{ r.email }} {{ r.phone }}</span></td>
                <td>{{ r.promisedStars }}</td>
                <td>{{ r.status }}</td>
                <td>
                  @if (r.status === 'Unlinked') {
                    <button pButton type="button" size="small" severity="secondary" label="Link…" (click)="linking.set(r)"></button>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="archive__sub">No archive records.</td></tr>
            }
          </tbody>
        </table>

        @if (linking(); as r) {
          <form class="archive__link" (submit)="$event.preventDefault(); link()">
            <strong>Link #{{ r.legacyId }}</strong>
            <input placeholder="Customer ID to link to" [(ngModel)]="linkUserId" name="linkUser" required />
            <input placeholder="Reason (required) — how was ownership verified?" [(ngModel)]="linkReason" name="linkReason" maxlength="500" required />
            <button pButton type="submit" label="Link" [disabled]="!linkUserId.trim() || !linkReason.trim() || busy()"></button>
            <button pButton type="button" severity="secondary" [text]="true" label="Cancel" (click)="linking.set(null)"></button>
          </form>
        }
      </div>
    </section>
  `,
  styles: `
    .archive__panel { margin-bottom: 1.5rem; padding: 1.25rem; border: 1px solid var(--color-border); border-radius: 12px; }
    .archive__hint { margin: 0 0 1rem; color: var(--color-text-secondary); font-size: 0.875rem; }
    .archive__actions, .archive__filters, .archive__link { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.75rem; align-items: center; }
    .archive__filters input, .archive__filters select, .archive__link input { min-height: 2.5rem; padding: 0 0.6rem; border: 1px solid var(--color-border); border-radius: 8px; background: transparent; color: inherit; }
    .archive__link input { flex: 1 1 14rem; }
    .archive__table { width: 100%; border-collapse: collapse; font-size: 0.875rem; margin-top: 0.75rem; }
    .archive__table th, .archive__table td { padding: 0.5rem 0.6rem; border-bottom: 1px solid var(--color-border); text-align: start; vertical-align: top; }
    .archive__sub { display: block; font-size: 0.75rem; color: var(--color-text-secondary); }
    .archive__error { color: var(--color-danger); }
  `,
})
export class ArchiveImportPageComponent implements OnInit {
  private readonly api = inject(ApiClientService);

  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'Old archive import' });
  protected readonly file = signal<File | null>(null);
  protected readonly report = signal<ImportReport | null>(null);
  protected readonly previewed = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly records = signal<readonly ArchiveRecord[]>([]);
  protected readonly linking = signal<ArchiveRecord | null>(null);

  protected search = '';
  protected statusFilter = '';
  protected linkUserId = '';
  protected linkReason = '';

  ngOnInit(): void {
    void this.loadRecords();
  }

  protected onFile(event: Event): void {
    this.file.set((event.target as HTMLInputElement).files?.item(0) ?? null);
    this.previewed.set(false);
    this.report.set(null);
  }

  protected async run(commit: boolean): Promise<void> {
    const file = this.file();
    if (!file) {
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    try {
      const form = new FormData();
      form.append('file', file);
      this.report.set(await firstValueFrom(this.api.post<ImportReport>(`${BASE}/${commit ? 'import' : 'preview'}`, form)));
      this.previewed.set(!commit);
      if (commit) {
        await this.loadRecords();
      }
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async loadRecords(): Promise<void> {
    try {
      const result = await firstValueFrom(
        this.api.get<PagedResult<ArchiveRecord>>(`${BASE}/records`, {
          params: { pageNumber: 1, pageSize: 50, ...(this.search.trim() ? { search: this.search.trim() } : {}), ...(this.statusFilter ? { status: this.statusFilter } : {}) },
        }),
      );
      this.records.set(result.items);
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  protected async link(): Promise<void> {
    const record = this.linking();
    if (!record) {
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.post(`${BASE}/records/${record.id}/link`, { userId: this.linkUserId.trim(), reason: this.linkReason.trim() }));
      this.linking.set(null);
      this.linkUserId = '';
      this.linkReason = '';
      await this.loadRecords();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.busy.set(false);
    }
  }

  private message(error: unknown): string {
    return error instanceof ApiError && error.message ? error.message : 'Something went wrong. Please try again.';
  }
}
