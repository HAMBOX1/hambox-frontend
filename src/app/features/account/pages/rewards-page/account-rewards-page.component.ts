import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { DialogModule } from 'primeng/dialog';

import { HamboxTranslateRefreshDirective } from '../../../../shared/directives/hambox-translate-refresh.directive';
import { HamboxDatePipe } from '../../../../shared/pipes/hambox-date.pipe';
import { GiftOption, RewardCatalogItem } from '../../models/account-rewards.model';
import { AccountRewardsFacade } from '../../services/account-rewards.facade';

@Component({
  selector: 'app-account-rewards-page',
  standalone: true,
  imports: [DecimalPipe, RouterLink, DialogModule, HamboxDatePipe, TranslatePipe, HamboxTranslateRefreshDirective],
  templateUrl: './account-rewards-page.component.html',
  styleUrl: './account-rewards-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountRewardsPageComponent implements OnInit {
  private readonly facade = inject(AccountRewardsFacade);
  protected readonly translate = inject(TranslateService);

  protected readonly catalog = this.facade.catalog;
  protected readonly redemptions = this.facade.redemptions;
  protected readonly gift = this.facade.gift;
  protected readonly vault = this.facade.vault;
  protected readonly style = this.facade.style;
  protected readonly missions = this.facade.missions;
  protected readonly loading = this.facade.loading;
  protected readonly error = this.facade.error;
  protected readonly actionError = this.facade.actionError;
  protected readonly busy = this.facade.busy;

  protected readonly selected = signal<RewardCatalogItem | null>(null);
  protected readonly selectedGift = signal<GiftOption | null>(null);
  protected readonly doneOrder = signal<string | null>(null);
  protected readonly doneCoupon = signal<string | null>(null);

  ngOnInit(): void {
    void this.facade.load();
  }

  protected name(item: { nameEn: string; nameAr: string }): string {
    return this.translate.currentLang() === 'ar' ? item.nameAr : item.nameEn;
  }

  protected canRedeem(item: RewardCatalogItem): boolean {
    return item.inStock && !item.lockReason && item.missingStars === 0;
  }

  protected async confirmRedeem(): Promise<void> {
    const item = this.selected();
    if (!item) {
      return;
    }

    const result = await this.facade.redeem(item);
    if (result) {
      this.selected.set(null);
      this.doneCoupon.set(result.couponCode);
      this.doneOrder.set(result.couponCode ? null : result.orderNumber);
    }
  }

  protected async confirmGift(): Promise<void> {
    const option = this.selectedGift();
    if (!option) {
      return;
    }

    const result = await this.facade.claimGift(option.rewardId);
    if (result) {
      this.selectedGift.set(null);
      this.doneOrder.set(result.orderNumber);
    }
  }

  protected buyCosmetic(id: string): void {
    void this.facade.buyCosmetic(id);
  }

  protected toggleCosmetic(id: string): void {
    void this.facade.toggleCosmetic(id);
  }

  protected toggleGoal(item: RewardCatalogItem): void {
    void this.facade.setGoal(item, !item.isGoal);
  }
}
