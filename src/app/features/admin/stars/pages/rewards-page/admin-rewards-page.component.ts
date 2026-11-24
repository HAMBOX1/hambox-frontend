import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { firstValueFrom } from 'rxjs';

import { ApiClientService } from '../../../../../core/api/api-client.service';
import { ADMIN_LOYALTY_API, ADMIN_STARS_API, PROMOTIONS_API } from '../../../../../core/api/api-endpoints';
import { ApiError } from '../../../../../core/models/api-error.model';
import { PERMISSIONS } from '../../../../../core/permissions/permission.constants';
import {
  AdminConfirmDialogComponent,
  AdminEmptyStateComponent,
  AdminErrorAlertComponent,
  AdminPageHeaderComponent,
  AdminSectionCardComponent,
  AdminStatusBadgeComponent,
  ProductPickerComponent,
} from '../../../../../shared/components/admin';
import { adminBreadcrumbs } from '../../../../../shared/components/admin/admin-breadcrumb.helpers';
import { HasPermissionDirective } from '../../../../../shared/directives/has-permission.directive';
import { HamboxDatePipe } from '../../../../../shared/pipes/hambox-date.pipe';
import { ProductVariantDto } from '../../../../catalog/models/inventory-api.model';
import { InventoryApiService } from '../../../../catalog/services/inventory-api.service';
import { PromotionListItemDto, PromotionListResult } from '../../../promotions/models/promotion-api.model';
import { LoyaltyRank } from '../../../loyalty/models/admin-loyalty.model';
import { AdminRedemption, AdminReward, AdminRewardInput, EMPTY_REWARD } from '../../models/admin-rewards.model';

@Component({
  selector: 'app-admin-rewards-page',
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
    AdminEmptyStateComponent,
    AdminStatusBadgeComponent,
    AdminConfirmDialogComponent,
    ProductPickerComponent,
  ],
  providers: [MessageService],
  templateUrl: './admin-rewards-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminRewardsPageComponent implements OnInit {
  private readonly api = inject(ApiClientService);
  private readonly inventory = inject(InventoryApiService);
  private readonly messages = inject(MessageService);
  private readonly translate = inject(TranslateService);

  protected readonly permissions = PERMISSIONS;
  protected readonly breadcrumbs = adminBreadcrumbs({ label: 'ADMIN.REWARDS.TITLE' });

  protected readonly rewards = signal<readonly AdminReward[]>([]);
  protected readonly redemptions = signal<readonly AdminRedemption[]>([]);
  protected readonly ranks = signal<readonly LoyaltyRank[]>([]);
  protected readonly variants = signal<readonly ProductVariantDto[]>([]);
  protected readonly couponCampaigns = signal<readonly PromotionListItemDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly editingId = signal<string | null>(null);
  protected readonly editorOpen = signal(false);
  protected readonly draft = signal<AdminRewardInput>({ ...EMPTY_REWARD });
  protected readonly deleting = signal<AdminReward | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected rankOptions(): { key: string | null; name: string }[] {
    return [{ key: null, name: this.translate.instant('ADMIN.REWARDS.ANY_RANK') }, ...this.ranks().map((r) => ({ key: r.key, name: r.nameEn }))];
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [rewards, redemptions, ranks] = await Promise.all([
        firstValueFrom(this.api.get<AdminReward[]>(ADMIN_STARS_API.rewards)),
        firstValueFrom(this.api.get<AdminRedemption[]>(ADMIN_STARS_API.redemptions)),
        firstValueFrom(this.api.get<LoyaltyRank[]>(ADMIN_LOYALTY_API.ranks)).catch(() => [] as LoyaltyRank[]),
      ]);
      this.rewards.set(rewards);
      this.redemptions.set(redemptions);
      this.ranks.set(ranks);
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected openCreate(): void {
    this.editingId.set(null);
    this.draft.set({ ...EMPTY_REWARD });
    this.variants.set([]);
    void this.loadCampaigns();
    this.editorOpen.set(true);
  }

  protected async openEdit(reward: AdminReward): Promise<void> {
    this.editingId.set(reward.id);
    this.draft.set({ ...reward });
    this.editorOpen.set(true);
    void this.loadCampaigns();
    if (!reward.couponPromotionId) {
      await this.loadVariants(reward.productId);
    }
  }

  protected patch(partial: Partial<AdminRewardInput>): void {
    this.draft.update((current) => ({ ...current, ...partial }));
  }

  protected async onProductChange(ids: readonly string[]): Promise<void> {
    const productId = ids.at(0) ?? '';
    this.patch({ productId, productVariantId: '' });
    this.variants.set([]);
    if (productId) {
      await this.loadVariants(productId);
    }
  }

  protected canSave(): boolean {
    const d = this.draft();
    const target = d.couponPromotionId ? !!d.titleEn?.trim() : !!d.productId && !!d.productVariantId;
    return target && d.starsPrice > 0;
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) {
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    try {
      const id = this.editingId();
      await firstValueFrom(
        id
          ? this.api.put<string>(ADMIN_STARS_API.reward(id), this.draft())
          : this.api.post<string>(ADMIN_STARS_API.rewards, this.draft()),
      );
      this.editorOpen.set(false);
      this.toast('ADMIN.REWARDS.TOAST.SAVED');
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected async confirmDelete(): Promise<void> {
    const reward = this.deleting();
    this.deleting.set(null);
    if (!reward) {
      return;
    }

    try {
      await firstValueFrom(this.api.delete<void>(ADMIN_STARS_API.reward(reward.id)));
      this.toast('ADMIN.REWARDS.TOAST.DELETED');
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  protected toLocal(utc: string | null): string {
    return utc ? new Date(utc).toISOString().slice(0, 16) : '';
  }

  protected fromLocal(local: string | null): string | null {
    return local ? new Date(local).toISOString() : null;
  }

  protected setCoupon(enabled: boolean): void {
    this.patch(
      enabled
        ? { couponPromotionId: this.couponCampaigns().at(0)?.id ?? null, isGiftOption: false }
        : { couponPromotionId: null, titleEn: null, titleAr: null },
    );
  }

  private async loadCampaigns(): Promise<void> {
    try {
      const result = await firstValueFrom(
        this.api.get<PromotionListResult>(PROMOTIONS_API.promotions, { params: { pageNumber: 1, pageSize: 100, type: 'CouponCode' } }),
      );
      this.couponCampaigns.set(result.items);
    } catch {
      this.couponCampaigns.set([]);
    }
  }

  private async loadVariants(productId: string): Promise<void> {
    try {
      this.variants.set(await firstValueFrom(this.inventory.getProductVariants(productId)));
    } catch {
      this.variants.set([]);
    }
  }

  private toast(key: string): void {
    this.messages.add({ severity: 'success', summary: this.translate.instant(key), life: 3000 });
  }

  private message(error: unknown): string {
    return error instanceof ApiError ? error.message : this.translate.instant('ADMIN.REWARDS.GENERIC_ERROR');
  }
}
