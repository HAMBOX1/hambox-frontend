import { DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { firstValueFrom } from 'rxjs';

import { PERMISSIONS } from '../../../../core/permissions/permission.constants';
import { PermissionService } from '../../../../core/permissions/permission.service';
import { API_BASE_URL } from '../../../../core/tokens/api-base-url.token';
import { ApiError } from '../../../../core/models/api-error.model';
import { HasPermissionPipe } from '../../../../shared/pipes/has-permission.pipe';

interface Issue {
  readonly row: number;
  readonly message: string;
}

interface Change {
  readonly productId: string;
  readonly productName: string;
  readonly filterKey: string;
  readonly oldValues: string;
  readonly newValues: string;
  readonly variantId?: string | null;
  readonly sku?: string | null;
  /** The variant takes its product's values, before and after. */
  readonly oldFollows?: boolean;
  readonly newFollows?: boolean;
  /** Set for a library change: the value it is about (none for the filter itself) and the column of the sheet. */
  readonly valueKey?: string | null;
  readonly field?: string | null;
}

interface Preview {
  readonly totalRows: number;
  readonly productsToChange: number;
  readonly variantsToChange: number;
  readonly filtersToCreate: number;
  readonly filtersToUpdate: number;
  readonly unchangedRows: number;
  readonly totalChanges: number;
  readonly valuesToAdd: number;
  readonly valuesToRemove: number;
  readonly errors: readonly Issue[];
  readonly warnings: readonly Issue[];
  readonly changes: readonly Change[];
  readonly newValues: readonly string[];
  readonly applied: boolean;
  readonly logId: string | null;
  readonly fingerprint: string;
}

interface ImportLog {
  readonly id: string;
  readonly kind: string;
  readonly mode: string;
  readonly fileName: string;
  readonly rowCount: number;
  readonly changedCount: number;
  readonly appliedOnUtc: string;
  readonly undoneOnUtc: string | null;
}

type ImportKind = 'products' | 'definitions';

/**
 * Bulk management of filters from Excel / CSV: export the filter library or the products and variants with their filter values, fill the
 * sheet in, then check it (nothing is changed), apply it, and undo it from the history if needed.
 */
@Component({
  selector: 'app-filter-import-export',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, TranslatePipe, ButtonModule, SelectModule, HasPermissionPipe],
  template: `
    <div class="ie">
      <section class="ie__card">
        <h3>{{ 'ADMIN.FILTER_SHEETS.EXPORT' | translate }}</h3>
        <p class="ie__note">{{ 'ADMIN.FILTER_SHEETS.EXPORT_NOTE' | translate }}</p>
        <div class="ie__row">
          <p-select
            [options]="[...categories()]"
            optionLabel="label"
            optionValue="id"
            [showClear]="true"
            [filter]="true"
            appendTo="body"
            [placeholder]="'ADMIN.FILTER_SHEETS.ALL_PRODUCTS' | translate"
            [ngModel]="exportCategoryId()"
            (ngModelChange)="exportCategoryId.set($event)"
          />
          <p-select [options]="formats" optionLabel="label" optionValue="value" appendTo="body" [ngModel]="format()" (ngModelChange)="format.set($event)" />
        </div>
        <div class="ie__row">
          @if (permissions.Products.View | hamboxHasPermission) {
            <button pButton type="button" data-testid="export-products" icon="pi pi-download" [label]="'ADMIN.FILTER_SHEETS.EXPORT_PRODUCTS' | translate" severity="secondary" [loading]="busy() === 'products'" (click)="download('products')"></button>
            <button pButton type="button" icon="pi pi-file" [label]="'ADMIN.FILTER_SHEETS.TEMPLATE' | translate" severity="secondary" [text]="true" [loading]="busy() === 'template'" (click)="download('template')"></button>
          }
          @if (permissions.Categories.View | hamboxHasPermission) {
            <button pButton type="button" data-testid="export-definitions" icon="pi pi-download" [label]="'ADMIN.FILTER_SHEETS.EXPORT_LIBRARY' | translate" severity="secondary" [loading]="busy() === 'definitions'" (click)="download('definitions')"></button>
          }
        </div>
      </section>

      @if (kinds().length) {
      <section class="ie__card">
        <h3>{{ 'ADMIN.FILTER_SHEETS.IMPORT' | translate }}</h3>
        <div class="ie__row">
          <p-select [options]="[...kinds()]" optionValue="value" appendTo="body" [ngModel]="chosenKind()" (ngModelChange)="kind.set($event); reset()">
            <ng-template #item let-option>{{ option.labelKey | translate }}</ng-template>
            <ng-template #selectedItem let-option>{{ option.labelKey | translate }}</ng-template>
          </p-select>
          <input type="file" accept=".xlsx,.csv" [attr.aria-label]="'ADMIN.FILTER_SHEETS.FILE' | translate" (change)="onFile($event)" />
        </div>
        @if (chosenKind() === 'products') {
          <p class="ie__note">{{ 'ADMIN.FILTER_SHEETS.PRODUCTS_NOTE' | translate }}</p>
          <p class="ie__note">{{ 'ADMIN.FILTER_SHEETS.VARIANTS_NOTE' | translate }}</p>
          <div class="ie__row">
            <p-select [options]="modes" optionValue="value" appendTo="body" [ngModel]="mode()" (ngModelChange)="mode.set($event); reset()">
              <ng-template #item let-option>{{ option.labelKey | translate }}</ng-template>
              <ng-template #selectedItem let-option>{{ option.labelKey | translate }}</ng-template>
            </p-select>
            <label class="ie__check"><input type="checkbox" [ngModel]="allowNew()" (ngModelChange)="allowNew.set($event); reset()" /> {{ 'ADMIN.FILTER_SHEETS.ALLOW_NEW' | translate }}</label>
          </div>
        } @else {
          <p class="ie__note">{{ 'ADMIN.FILTER_SHEETS.LIBRARY_NOTE' | translate }}</p>
        }
        <div class="ie__row">
          <button pButton type="button" icon="pi pi-search" [label]="'ADMIN.FILTER_SHEETS.CHECK' | translate" [disabled]="!file() || !!busy()" [loading]="busy() === 'check'" (click)="run(false)"></button>
          <button pButton type="button" icon="pi pi-check" [label]="'ADMIN.FILTER_SHEETS.APPLY' | translate" [disabled]="!canApply()" [loading]="busy() === 'apply'" (click)="run(true)"></button>
        </div>

        @if (preview(); as result) {
          <div class="ie__result" [class.has-errors]="result.errors.length > 0" role="status">
            <strong>
              @if (result.applied) {
                {{ 'ADMIN.FILTER_SHEETS.APPLIED' | translate }}
              } @else if (result.errors.length > 0) {
                {{ 'ADMIN.FILTER_SHEETS.PROBLEMS' | translate: { count: result.errors.length } }}
              } @else if (result.totalChanges === 0) {
                {{ 'ADMIN.FILTER_SHEETS.NOTHING' | translate }}
              } @else {
                {{ 'ADMIN.FILTER_SHEETS.READY' | translate }}
              }
            </strong>
            <span>
              @if (chosenKind() === 'products') {
                {{ 'ADMIN.FILTER_SHEETS.PRODUCT_COUNTS' | translate: { products: result.productsToChange, variants: result.variantsToChange, added: result.valuesToAdd, removed: result.valuesToRemove } }}
              } @else {
                {{ 'ADMIN.FILTER_SHEETS.LIBRARY_COUNTS' | translate: { created: result.filtersToCreate, updated: result.filtersToUpdate, added: result.valuesToAdd } }}
              }
              {{ 'ADMIN.FILTER_SHEETS.UNCHANGED' | translate: { count: result.unchangedRows, total: result.totalRows } }}
            </span>

            @for (warning of result.warnings; track $index) {
              <p class="ie__warn">{{ warning.row ? ('ADMIN.FILTER_SHEETS.ROW' | translate: { row: warning.row }) + ' ' : '' }}<bdi>{{ warning.message }}</bdi></p>
            }
            @if (result.newValues.length) {
              <p class="ie__warn">{{ 'ADMIN.FILTER_SHEETS.NEW_VALUES' | translate }} <bdi>{{ result.newValues.join(', ') }}</bdi></p>
            }
            @if (result.errors.length) {
              <ul class="ie__errors">
                @for (error of result.errors.slice(0, 30); track $index) {
                  <li>{{ error.row ? ('ADMIN.FILTER_SHEETS.ROW' | translate: { row: error.row }) + ' ' : '' }}<bdi>{{ error.message }}</bdi></li>
                }
              </ul>
              @if (result.errors.length > 30) {
                <p class="ie__note">{{ 'ADMIN.FILTER_SHEETS.MORE_ERRORS' | translate: { count: result.errors.length - 30 } }}</p>
              }
              <button pButton type="button" size="small" icon="pi pi-download" [label]="'ADMIN.FILTER_SHEETS.ERROR_REPORT' | translate" severity="secondary" (click)="downloadReport(result)"></button>
            }
            @if (result.changes.length) {
              <div class="ie__table-wrap">
                <table class="ie__table">
                  <thead>
                    <tr>
                      @if (chosenKind() === 'products') {
                        <th>{{ 'ADMIN.FILTER_SHEETS.PRODUCT' | translate }}</th><th>{{ 'ADMIN.FILTER_SHEETS.VARIANT' | translate }}</th><th>{{ 'ADMIN.FILTER_SHEETS.FILTER' | translate }}</th>
                      } @else {
                        <th>{{ 'ADMIN.FILTER_SHEETS.FILTER' | translate }}</th><th>{{ 'ADMIN.FILTER_SHEETS.VALUE' | translate }}</th><th>{{ 'ADMIN.FILTER_SHEETS.COLUMN' | translate }}</th>
                      }
                      <th>{{ 'ADMIN.FILTER_SHEETS.BEFORE' | translate }}</th><th>{{ 'ADMIN.FILTER_SHEETS.AFTER' | translate }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (change of result.changes; track $index) {
                      <tr>
                        @if (chosenKind() === 'products') {
                          <td>{{ change.productName }}</td><td>{{ change.sku || '—' }}</td><td>{{ change.filterKey }}</td>
                        } @else {
                          <td>{{ change.productName }} <small>({{ change.filterKey }})</small></td><td>{{ change.valueKey || '—' }}</td><td>{{ change.field }}</td>
                        }
                        <td>{{ change.oldFollows ? ('ADMIN.FILTER_SHEETS.FOLLOWS' | translate: { values: change.oldValues || '—' }) : change.oldValues || '—' }}</td>
                        <td>{{ change.newFollows ? ('ADMIN.FILTER_SHEETS.FOLLOWS' | translate: { values: change.newValues || '—' }) : change.newValues || '—' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              @if (result.totalChanges > result.changes.length) {
                <p class="ie__note">{{ 'ADMIN.FILTER_SHEETS.FIRST_CHANGES' | translate: { shown: result.changes.length, total: result.totalChanges } }}</p>
              }
            }
          </div>
        }
      </section>
      }

      <section class="ie__card">
        <h3>{{ 'ADMIN.FILTER_SHEETS.HISTORY' | translate }}</h3>
        <p class="ie__note">{{ 'ADMIN.FILTER_SHEETS.HISTORY_NOTE' | translate }} <a routerLink="/admin/catalog-history">{{ 'ADMIN.FILTER_SHEETS.CHANGE_HISTORY' | translate }}</a></p>
        @if (logs().length === 0) {
          <p class="ie__note">{{ 'ADMIN.FILTER_SHEETS.NO_IMPORTS' | translate }}</p>
        } @else {
          <div class="ie__table-wrap">
            <table class="ie__table">
              <thead><tr><th>{{ 'ADMIN.FILTER_SHEETS.WHEN' | translate }}</th><th>{{ 'ADMIN.FILTER_SHEETS.WHAT' | translate }}</th><th>{{ 'ADMIN.FILTER_SHEETS.FILE' | translate }}</th><th>{{ 'ADMIN.FILTER_SHEETS.ROWS' | translate }}</th><th>{{ 'ADMIN.FILTER_SHEETS.CHANGED' | translate }}</th><th></th></tr></thead>
              <tbody>
                @for (log of logs(); track log.id) {
                  <tr [class.is-undone]="log.undoneOnUtc">
                    <td>{{ log.appliedOnUtc | date: 'medium' }}</td>
                    <td>{{ whatKey(log) | translate }}</td>
                    <td>{{ log.fileName }}</td>
                    <td>{{ log.rowCount }}</td>
                    <td>{{ log.changedCount }}</td>
                    <td>
                      @if (log.undoneOnUtc) {
                        <em>{{ 'ADMIN.FILTER_SHEETS.UNDONE' | translate }}</em>
                      } @else if (log.kind === 'Products' && (permissions.Products.Edit | hamboxHasPermission)) {
                        <button pButton type="button" size="small" [label]="'ADMIN.FILTER_SHEETS.UNDO' | translate" severity="secondary" [text]="true" [disabled]="!!busy()" (click)="undo(log)"></button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    </div>
  `,
  styles: `
    .ie {
      display: grid;
      gap: 1rem;
    }

    .ie__card {
      display: grid;
      gap: 0.75rem;
      padding: 1rem;
      border: 1px solid var(--admin-border-default);
      border-radius: 0.75rem;
      background: var(--admin-bg-panel);
    }

    .ie__card h3 {
      margin: 0;
    }

    .ie__note {
      margin: 0;
      color: var(--admin-text-secondary);
    }

    .ie__row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.6rem;
    }

    .ie__check {
      display: flex;
      align-items: center;
      gap: 0.4rem;
    }

    .ie__result {
      display: grid;
      gap: 0.5rem;
      padding: 0.85rem;
      border: 1px solid color-mix(in srgb, var(--admin-primary) 50%, transparent);
      border-radius: 0.6rem;
    }

    .ie__result.has-errors {
      border-color: color-mix(in srgb, var(--admin-accent-red, #e5484d) 60%, transparent);
    }

    .ie__warn {
      margin: 0;
      color: var(--admin-accent-amber, #f5b840);
    }

    .ie__errors {
      margin: 0;
      padding-inline-start: 1.2rem;
      color: var(--admin-accent-red, #e5484d);
    }

    .ie__table-wrap {
      max-height: 22rem;
      overflow: auto;
    }

    .ie__table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;
    }

    .ie__table th,
    .ie__table td {
      padding: 0.4rem 0.6rem;
      border-bottom: 1px solid var(--admin-border-subtle);
      text-align: start;
    }

    .is-undone {
      opacity: 0.55;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterImportExportComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);
  private readonly messages = inject(MessageService);
  private readonly translate = inject(TranslateService);
  private readonly staff = inject(PermissionService);

  /** Platforms / categories the product export can be limited to. */
  readonly categories = input<readonly { id: string; label: string }[]>([]);
  protected readonly permissions = PERMISSIONS.Catalog;

  protected readonly formats = [
    { label: 'Excel (.xlsx)', value: 'xlsx' },
    { label: 'CSV', value: 'csv' },
  ];
  /** The sheets this member of staff may import. */
  protected readonly kinds = computed(() =>
    [
      { labelKey: 'ADMIN.FILTER_SHEETS.KIND_PRODUCTS', value: 'products' as ImportKind, permission: PERMISSIONS.Catalog.Products.Edit },
      { labelKey: 'ADMIN.FILTER_SHEETS.KIND_LIBRARY', value: 'definitions' as ImportKind, permission: PERMISSIONS.Catalog.Categories.Edit },
    ].filter((kind) => this.staff.isOwner() || this.staff.hasPermission(kind.permission)),
  );
  protected readonly modes = [
    { labelKey: 'ADMIN.FILTER_SHEETS.MODE_MERGE', value: 'Merge' },
    { labelKey: 'ADMIN.FILTER_SHEETS.MODE_REPLACE', value: 'Replace' },
    { labelKey: 'ADMIN.FILTER_SHEETS.MODE_REMOVE', value: 'Remove' },
  ];

  protected readonly format = signal('xlsx');
  protected readonly exportCategoryId = signal<string | null>(null);
  protected readonly kind = signal<ImportKind>('products');
  protected readonly chosenKind = computed(() => this.kinds().find((k) => k.value === this.kind())?.value ?? this.kinds()[0]?.value ?? 'products');
  protected readonly mode = signal('Merge');
  protected readonly allowNew = signal(false);
  protected readonly file = signal<File | null>(null);
  protected readonly preview = signal<Preview | null>(null);
  protected readonly logs = signal<readonly ImportLog[]>([]);
  protected readonly busy = signal<string | null>(null);

  protected readonly canApply = computed(() => {
    const result = this.preview();
    return !!this.file() && !this.busy() && !!result && !result.applied && result.errors.length === 0 && result.totalChanges > 0;
  });

  ngOnInit(): void {
    void this.loadLogs();
  }

  protected onFile(event: Event): void {
    this.file.set((event.target as HTMLInputElement).files?.[0] ?? null);
    this.reset();
  }

  protected reset(): void {
    this.preview.set(null);
  }

  protected async download(what: 'products' | 'definitions' | 'template'): Promise<void> {
    this.busy.set(what);
    try {
      let params = new HttpParams().set('format', this.format());
      let path = '/api/v1/filters/export/definitions';
      if (what !== 'definitions') {
        path = '/api/v1/filters/export/products';
        if (what === 'template') {
          params = params.set('template', true);
        } else if (this.exportCategoryId()) {
          params = params.set('categoryId', this.exportCategoryId() as string);
        }
      }

      const response = await firstValueFrom(this.http.get(`${this.baseUrl}${path}`, { params, responseType: 'blob', observe: 'response' }));
      const disposition = response.headers.get('content-disposition') ?? '';
      const name = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)?.[1] ?? `filters.${this.format()}`;
      this.save(response.body as Blob, decodeURIComponent(name));
    } catch {
      this.messages.add({ severity: 'error', summary: this.text('EXPORT_FAILED'), life: 4000 });
    } finally {
      this.busy.set(null);
    }
  }

  protected async run(apply: boolean): Promise<void> {
    const file = this.file();
    if (!file) {
      return;
    }

    const form = new FormData();
    form.append('file', file);
    form.append('apply', String(apply));
    if (apply) {
      form.append('fingerprint', this.preview()?.fingerprint ?? '');
    }

    const kind = this.chosenKind();
    if (kind === 'products') {
      form.append('mode', this.mode());
      form.append('allowNewValues', String(this.allowNew()));
    }

    this.busy.set(apply ? 'apply' : 'check');
    try {
      const result = await firstValueFrom(
        this.http.post<Preview>(`${this.baseUrl}/api/v1/filters/import/${kind}`, form),
      );
      this.preview.set(result);
      if (result.applied) {
        this.messages.add({ severity: 'success', summary: this.text('APPLIED'), life: 4000 });
        await this.loadLogs();
      }
    } catch (error) {
      this.messages.add({ severity: 'error', summary: error instanceof ApiError && error.message ? error.message : this.text('READ_FAILED'), life: 6000 });
    } finally {
      this.busy.set(null);
    }
  }

  protected async undo(log: ImportLog): Promise<void> {
    if (!confirm(this.text('UNDO_CONFIRM', { file: log.fileName }))) {
      return;
    }

    this.busy.set('undo');
    try {
      await firstValueFrom(this.http.post(`${this.baseUrl}/api/v1/filters/import/logs/${log.id}/undo`, {}));
      this.messages.add({ severity: 'success', summary: this.text('UNDONE'), life: 4000 });
      this.reset();
      await this.loadLogs();
    } catch (error) {
      this.messages.add({ severity: 'error', summary: error instanceof ApiError && error.message ? error.message : this.text('UNDO_FAILED'), life: 5000 });
    } finally {
      this.busy.set(null);
    }
  }

  protected whatKey(log: ImportLog): string {
    return log.kind === 'Products' ? `ADMIN.FILTER_SHEETS.MODE_${log.mode.toUpperCase()}` : 'ADMIN.FILTER_SHEETS.KIND_LIBRARY';
  }

  private text(key: string, params?: object): string {
    return this.translate.instant(`ADMIN.FILTER_SHEETS.${key}`, params) as string;
  }

  protected downloadReport(result: Preview): void {
    const lines = ['Row,Problem', ...result.errors.map((e) => `${e.row},"${e.message.replace(/"/g, '""')}"`)];
    this.save(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'filter-import-errors.csv');
  }

  private save(blob: Blob, name: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
  }

  private async loadLogs(): Promise<void> {
    try {
      this.logs.set(await firstValueFrom(this.http.get<readonly ImportLog[]>(`${this.baseUrl}/api/v1/filters/import/logs`)));
    } catch {
      this.logs.set([]);
    }
  }
}
