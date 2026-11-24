import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';

import { LOYALTY_REPORTS_API } from '../../../../../core/api/api-endpoints';
import { API_BASE_URL } from '../../../../../core/tokens/api-base-url.token';
import { PERMISSIONS } from '../../../../../core/permissions/permission.constants';
import {
  AdminErrorAlertComponent,
  AdminPageHeaderComponent,
  AdminSectionCardComponent,
  AdminStatusBadgeComponent,
} from '../../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../../shared/components/admin/admin-breadcrumb.helpers';
import { HasPermissionDirective } from '../../../../../shared/directives/has-permission.directive';
import { HamboxDatePipe } from '../../../../../shared/pipes/hambox-date.pipe';
import { LoyaltyRank, LoyaltyRankInput } from '../../models/admin-loyalty.model';
import { AdminLoyaltyFacade } from '../../services/admin-loyalty.facade';

@Component({
  selector: 'app-admin-loyalty-ranks-page',
  standalone: true,
  imports: [
    FormsModule,
    TranslatePipe,
    ButtonModule,
    CheckboxModule,
    DialogModule,
    InputNumberModule,
    InputTextModule,
    SelectModule,
    TableModule,
    ToastModule,
    HasPermissionDirective,
    HamboxDatePipe,
    AdminPageHeaderComponent,
    AdminSectionCardComponent,
    AdminErrorAlertComponent,
    AdminStatusBadgeComponent,
  ],
  providers: [AdminLoyaltyFacade, MessageService],
  templateUrl: './admin-loyalty-ranks-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminLoyaltyRanksPageComponent implements OnInit {
  private readonly facade = inject(AdminLoyaltyFacade);
  private readonly messages = inject(MessageService);
  private readonly translate = inject(TranslateService);
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  protected readonly reportKinds = ['stars', 'stars-summary', 'subscriptions', 'referrals', 'redemptions', 'business-orders'] as const;
  protected reportFrom = '';
  protected reportTo = '';

  protected readonly permissions = PERMISSIONS;
  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.LOYALTY.TITLE' });

  protected readonly ranks = this.facade.ranks;
  protected readonly loading = this.facade.loading;
  protected readonly saving = this.facade.saving;
  protected readonly error = this.facade.error;
  protected readonly customer = this.facade.customer;

  protected readonly editing = signal<LoyaltyRank | null>(null);
  protected readonly draft = signal<LoyaltyRankInput | null>(null);

  protected userId = '';
  protected pinKey: string | null = null;
  protected pinReason = '';

  ngOnInit(): void {
    void this.facade.loadRanks();
  }

  protected openEdit(rank: LoyaltyRank): void {
    this.editing.set(rank);
    this.draft.set({ ...rank });
  }

  protected patch(partial: Partial<LoyaltyRankInput>): void {
    this.draft.update((current) => (current ? { ...current, ...partial } : current));
  }

  protected async saveRank(): Promise<void> {
    const rank = this.editing();
    const draft = this.draft();
    if (rank && draft && (await this.facade.saveRank(rank.id, draft))) {
      this.editing.set(null);
      this.toast('ADMIN.LOYALTY.TOAST.SAVED');
    }
  }

  protected async recalculate(): Promise<void> {
    if (await this.facade.recalculate()) {
      this.toast('ADMIN.LOYALTY.TOAST.RECALCULATED');
    }
  }

  protected async lookup(): Promise<void> {
    if (this.userId.trim()) {
      await this.facade.loadCustomer(this.userId);
    }
  }

  protected async downloadReport(kind: string, format: 'csv' | 'xlsx'): Promise<void> {
    let params = new HttpParams().set('format', format);
    if (this.reportFrom) {
      params = params.set('from', new Date(this.reportFrom).toISOString());
    }

    if (this.reportTo) {
      params = params.set('to', new Date(`${this.reportTo}T23:59:59`).toISOString());
    }

    const blob = await firstValueFrom(this.http.get(`${this.baseUrl}${LOYALTY_REPORTS_API(kind)}`, { params, responseType: 'blob' }));
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${kind}-${new Date().toISOString().slice(0, 10)}.${format}`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  protected canPin(): boolean {
    return this.pinReason.trim().length > 0;
  }

  protected async applyPin(release: boolean): Promise<void> {
    const customer = this.customer();
    if (!customer || !this.canPin()) {
      return;
    }

    if (await this.facade.setCustomerRank(customer.userId, release ? null : this.pinKey, this.pinReason.trim())) {
      this.pinReason = '';
      this.toast('ADMIN.LOYALTY.TOAST.RANK_SET');
    }
  }

  protected rankName(key: string | null): string {
    const rank = this.ranks().find((r) => r.key === key);
    return rank ? (this.translate.currentLang() === 'ar' ? rank.nameAr : rank.nameEn) : (key ?? '');
  }

  private toast(key: string): void {
    this.messages.add({ severity: 'success', summary: this.translate.instant(key), life: 3000 });
  }
}
