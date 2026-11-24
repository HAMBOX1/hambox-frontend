import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { ApiClientService } from '../../../../core/api/api-client.service';
import { THEMES_API } from '../../../../core/api/api-endpoints';
import { ThemeEngineService } from '../../../../core/theme/theme-engine.service';
import { HamboxTranslateRefreshDirective } from '../../../../shared/directives/hambox-translate-refresh.directive';
import { HamboxDatePipe } from '../../../../shared/pipes/hambox-date.pipe';
import { PointsTransactionType } from '../../models/account-api.model';
import { AccountPointsFacade } from '../../services/account-points.facade';

@Component({
  selector: 'app-account-points-page',
  standalone: true,
  imports: [
    DecimalPipe,
    RouterLink,
    HamboxDatePipe,
    TranslatePipe,
    HamboxTranslateRefreshDirective,
  ],
  templateUrl: './account-points-page.component.html',
  styleUrl: './account-points-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountPointsPageComponent implements OnInit {
  private readonly facade = inject(AccountPointsFacade);
  private readonly translate = inject(TranslateService);
  private readonly api = inject(ApiClientService);
  private readonly themeEngine = inject(ThemeEngineService);

  protected readonly themePreference = signal<{ useOriginalDesign: boolean; hasRankDesign: boolean } | null>(null);

  protected readonly summary = this.facade.summary;
  protected readonly loyalty = this.facade.loyalty;
  protected readonly loading = this.facade.loading;
  protected readonly error = this.facade.error;

  protected readonly history = this.facade.history;
  protected readonly historyLoading = this.facade.historyLoading;
  protected readonly historyError = this.facade.historyError;
  protected readonly typeFilter = this.facade.typeFilter;
  protected readonly pageNumber = this.facade.pageNumber;
  protected readonly totalPages = this.facade.totalPages;

  protected readonly typeOptions: readonly {
    value: PointsTransactionType | '';
    labelKey: string;
  }[] = [
    { value: '', labelKey: 'ACCOUNT.POINTS_UI.FILTER_ALL' },
    { value: 'Earned', labelKey: 'ACCOUNT.POINTS_UI.TYPE_EARNED' },
    { value: 'Reversed', labelKey: 'ACCOUNT.POINTS_UI.TYPE_REVERSED' },
    { value: 'ReferralReward', labelKey: 'ACCOUNT.POINTS_UI.TYPE_REFERRALREWARD' },
    { value: 'Redeemed', labelKey: 'ACCOUNT.POINTS_UI.TYPE_REDEEMED' },
    { value: 'AdminAdjustment', labelKey: 'ACCOUNT.POINTS_UI.TYPE_ADMINADJUSTMENT' },
    { value: 'Bonus', labelKey: 'ACCOUNT.POINTS_UI.TYPE_BONUS' },
    { value: 'Expired', labelKey: 'ACCOUNT.POINTS_UI.TYPE_EXPIRED' },
  ];

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    void this.facade.load();
    void this.facade.loadLoyalty();
    void this.loadThemePreference();
    void this.facade.loadHistory();
  }

  protected onTypeFilterChange(event: Event): void {
    this.facade.setTypeFilter(
      (event.target as HTMLSelectElement).value as PointsTransactionType | '',
    );
  }

  protected async toggleOriginalDesign(event: Event): Promise<void> {
    const useOriginalDesign = (event.target as HTMLInputElement).checked;
    this.themePreference.set(
      await firstValueFrom(this.api.put<{ useOriginalDesign: boolean; hasRankDesign: boolean }>(THEMES_API.preference, { useOriginalDesign })),
    );
    await this.themeEngine.loadActiveTheme();
  }

  private async loadThemePreference(): Promise<void> {
    try {
      this.themePreference.set(
        await firstValueFrom(this.api.get<{ useOriginalDesign: boolean; hasRankDesign: boolean }>(THEMES_API.preference)),
      );
    } catch {
      this.themePreference.set(null);
    }
  }

  protected rankName(rank: { nameEn: string; nameAr: string }): string {
    return this.translate.currentLang() === 'ar' ? rank.nameAr : rank.nameEn;
  }

  protected goToPage(page: number): void {
    this.facade.setPage(page);
  }
}
