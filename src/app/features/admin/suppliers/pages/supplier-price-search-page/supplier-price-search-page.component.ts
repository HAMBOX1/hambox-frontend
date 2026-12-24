import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TabsModule } from 'primeng/tabs';
import { firstValueFrom, Observable } from 'rxjs';

import { ApiClientService } from '../../../../../core/api/api-client.service';
import { SUPPLIERS_API } from '../../../../../core/api/api-endpoints';
import { parseApiError } from '../../../../../core/models/api-error.model';
import { API_BASE_URL } from '../../../../../core/tokens/api-base-url.token';
import {
  AdminEmptyStateComponent,
  AdminErrorAlertComponent,
  AdminFileDropzoneComponent,
  AdminLoadingSkeletonComponent,
  AdminPageHeaderComponent,
  AdminProgressBarComponent,
  AdminStatusBadgeComponent,
} from '../../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../../shared/components/admin/admin-breadcrumb.helpers';
import { downloadBlob } from '../../../analytics/utils/analytics-download.util';
import { SupplierOfferDto, SupplierPriceSearchDto, SupplierSheetMatchDto, SupplierSheetNamesDto } from '../../models/supplier.model';

/** Each name is a live question to every supplier, so a sheet goes in small steps: progress shows, and no request is long enough to time out. */
const NAMES_PER_STEP = 5;

/**
 * One search across every supplier, by hand or from a sheet of product names. It only reads: linking a product to a supplier stays
 * on the supplier's own pages.
 */
@Component({
  selector: 'app-supplier-price-search-page',
  standalone: true,
  imports: [
    DecimalPipe,
    NgTemplateOutlet,
    FormsModule,
    RouterLink,
    TranslatePipe,
    ButtonModule,
    InputTextModule,
    TabsModule,
    AdminEmptyStateComponent,
    AdminErrorAlertComponent,
    AdminFileDropzoneComponent,
    AdminLoadingSkeletonComponent,
    AdminPageHeaderComponent,
    AdminProgressBarComponent,
    AdminStatusBadgeComponent,
  ],
  templateUrl: './supplier-price-search-page.component.html',
  styleUrl: './supplier-price-search-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupplierPriceSearchPageComponent {
  private readonly api = inject(ApiClientService);
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL).replace(/\/$/, '');
  private readonly translate = inject(TranslateService);

  protected readonly breadcrumbs = adminBreadcrumbs(
    { label: this.translate.instant('ADMIN.SUPPLIERS.LIST.TITLE'), route: '/admin/suppliers' },
    { label: this.translate.instant('ADMIN.SUPPLIERS.PRICE_SEARCH.TITLE') },
  );

  // ─── By hand ───
  protected readonly term = signal('');
  protected readonly searching = signal(false);
  protected readonly result = signal<SupplierPriceSearchDto | null>(null);
  protected readonly searchError = signal<string | null>(null);
  protected readonly silent = computed(() => this.result()?.suppliers.filter((s) => s.status !== 'Ok') ?? []);
  protected readonly cut = computed(() => this.result()?.suppliers.filter((s) => s.mayHaveMore).map((s) => s.supplierName).join(', ') ?? '');
  /** Nothing found is only a full answer when every supplier answered. */
  protected readonly emptyKey = computed(() => {
    const silent = this.silent().length;
    const asked = this.result()?.suppliers.length ?? 0;
    return `ADMIN.SUPPLIERS.PRICE_SEARCH.${silent === 0 ? 'NOTHING' : silent === asked ? 'NOBODY' : 'NOTHING_SO_FAR'}`;
  });
  protected readonly anyOff = computed(() => this.result()?.items.some((i) => i.supplierEnabled === false) ?? false);
  private searchId = 0;

  // ─── From a sheet ───
  protected readonly fileName = signal('');
  protected readonly reading = signal(false);
  protected readonly running = signal(false);
  protected readonly downloading = signal(false);
  protected readonly sheet = signal<SupplierSheetNamesDto | null>(null);
  protected readonly rows = signal<readonly SupplierSheetMatchDto[]>([]);
  protected readonly sheetError = signal<string | null>(null);
  protected readonly percent = computed(() => {
    const total = this.sheet()?.rows.length ?? 0;
    return total ? Math.round((this.rows().length / total) * 100) : 0;
  });
  protected readonly counts = computed(() => {
    const rows = this.rows();
    return {
      found: rows.filter((r) => r.status === 'Found').length,
      review: rows.filter((r) => r.status === 'Review').length,
      missing: rows.filter((r) => r.status === 'NotFound').length,
    };
  });
  private stopped = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  protected async search(): Promise<void> {
    const term = this.term().trim();
    if (!term) {
      return;
    }

    const id = ++this.searchId;
    this.searching.set(true);
    this.searchError.set(null);
    try {
      const result = await firstValueFrom(this.api.get<SupplierPriceSearchDto>(SUPPLIERS_API.priceSearch, { params: { term } }));
      if (id === this.searchId) {
        this.result.set(result);
      }
    } catch (error) {
      if (id === this.searchId) {
        this.result.set(null);
        this.searchError.set(this.message(error));
      }
    } finally {
      if (id === this.searchId) {
        this.searching.set(false);
      }
    }
  }

  /** Only a price we know we would pay, for something on sale, can be called the lowest. The server sorts those first. */
  protected isLowest(offer: SupplierOfferDto, index: number): boolean {
    return index === 0 && offer.available && offer.priceBasis === 'Cost';
  }

  protected async readSheet(file: File): Promise<void> {
    if (this.reading() || this.running()) {
      return;
    }

    this.reading.set(true);
    this.sheetError.set(null);
    this.sheet.set(null);
    this.rows.set([]);
    this.fileName.set(file.name);
    try {
      const form = new FormData();
      form.append('file', file);
      this.sheet.set(await firstValueFrom(this.api.post<SupplierSheetNamesDto>(SUPPLIERS_API.priceSheetRead, form)));
    } catch (error) {
      this.sheetError.set(this.message(error));
      return;
    } finally {
      this.reading.set(false);
    }

    await this.run();
  }

  /** Also carries on after a stop or a dropped connection: rows already answered are not asked again. */
  protected async run(): Promise<void> {
    const names = this.sheet()?.rows ?? [];
    if (this.running()) {
      return;
    }

    this.stopped = false;
    this.sheetError.set(null);
    this.running.set(true);
    try {
      while (!this.stopped && this.rows().length < names.length) {
        const next = names.slice(this.rows().length, this.rows().length + NAMES_PER_STEP).map((n) => n.name);
        const answers = await firstValueFrom(this.api.post<readonly SupplierSheetMatchDto[]>(SUPPLIERS_API.priceSheetMatch, { names: next }));
        this.rows.update((rows) => [...rows, ...answers]);
      }
    } catch (error) {
      this.sheetError.set(this.message(error));
    } finally {
      this.running.set(false);
    }
  }

  protected stop(): void {
    this.stopped = true;
  }

  protected async download(): Promise<void> {
    await this.save(() => this.http.post(`${this.baseUrl}${SUPPLIERS_API.priceSheetExport}`, { rows: this.rows() }, { responseType: 'blob' }), 'supplier-prices.xlsx');
  }

  protected async downloadTemplate(): Promise<void> {
    await this.save(() => this.http.get(`${this.baseUrl}${SUPPLIERS_API.priceSheetTemplate}`, { responseType: 'blob' }), 'supplier-prices-template.xlsx');
  }

  private async save(request: () => Observable<Blob>, name: string): Promise<void> {
    this.downloading.set(true);
    try {
      downloadBlob(await firstValueFrom(request()), name);
    } catch {
      this.sheetError.set(this.translate.instant('ADMIN.SUPPLIERS.PRICE_SEARCH.FAILED'));
    } finally {
      this.downloading.set(false);
    }
  }

  private message(error: unknown): string {
    const { message } = parseApiError(error);
    // Without an answer from our own server there is only a technical line, which says nothing useful here.
    return message && !message.startsWith('Http failure') ? message : this.translate.instant('ADMIN.SUPPLIERS.PRICE_SEARCH.FAILED');
  }
}
