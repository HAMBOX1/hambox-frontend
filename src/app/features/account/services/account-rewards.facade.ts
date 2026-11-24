import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ApiClientService } from '../../../core/api/api-client.service';
import { ACCOUNT_API } from '../../../core/api/api-endpoints';
import { ApiError } from '../../../core/models/api-error.model';
import {
  MissionProgress,
  MonthlyGift,
  ProfileStyle,
  RewardCatalog,
  RewardCatalogItem,
  RewardRedemption,
  RewardRedemptionResult,
  Vault,
} from '../models/account-rewards.model';

@Injectable({ providedIn: 'root' })
export class AccountRewardsFacade {
  private readonly api = inject(ApiClientService);

  private readonly catalogState = signal<RewardCatalog | null>(null);
  private readonly redemptionsState = signal<readonly RewardRedemption[]>([]);
  private readonly giftState = signal<MonthlyGift | null>(null);
  private readonly vaultState = signal<Vault | null>(null);
  private readonly styleState = signal<ProfileStyle | null>(null);
  private readonly missionsState = signal<readonly MissionProgress[]>([]);
  private readonly loadingState = signal(false);
  private readonly errorState = signal(false);
  private readonly actionErrorState = signal<string | null>(null);
  private readonly busyState = signal(false);

  readonly catalog = this.catalogState.asReadonly();
  readonly redemptions = this.redemptionsState.asReadonly();
  readonly gift = this.giftState.asReadonly();
  readonly vault = this.vaultState.asReadonly();
  readonly style = this.styleState.asReadonly();
  readonly missions = this.missionsState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly actionError = this.actionErrorState.asReadonly();
  readonly busy = this.busyState.asReadonly();

  async load(): Promise<void> {
    this.loadingState.set(true);
    this.errorState.set(false);
    try {
      const [catalog, redemptions, gift] = await Promise.all([
        firstValueFrom(this.api.get<RewardCatalog>(ACCOUNT_API.rewards)),
        firstValueFrom(this.api.get<RewardRedemption[]>(ACCOUNT_API.rewardRedemptions)),
        firstValueFrom(this.api.get<MonthlyGift>(ACCOUNT_API.monthlyGift)),
      ]);
      this.catalogState.set(catalog);
      this.redemptionsState.set(redemptions);
      this.giftState.set(gift);
      this.vaultState.set(null);
      this.missionsState.set(await firstValueFrom(this.api.get<MissionProgress[]>(ACCOUNT_API.missions)).catch(() => []));
      this.styleState.set(await firstValueFrom(this.api.get<ProfileStyle>(ACCOUNT_API.profileStyle)).catch(() => null));
      if (gift.isMember) {
        await this.loadVault();
      }
    } catch {
      this.errorState.set(true);
    } finally {
      this.loadingState.set(false);
    }
  }

  async redeem(item: RewardCatalogItem): Promise<RewardRedemptionResult | null> {
    return this.act(() =>
      firstValueFrom(this.api.post<RewardRedemptionResult>(ACCOUNT_API.rewardRedeem(item.id), {})),
    );
  }

  async claimGift(rewardId: string): Promise<RewardRedemptionResult | null> {
    return this.act(() =>
      firstValueFrom(this.api.post<RewardRedemptionResult>(ACCOUNT_API.monthlyGiftClaim(rewardId), {})),
    );
  }

  async buyCosmetic(id: string): Promise<void> {
    const style = await this.act(() => firstValueFrom(this.api.post<ProfileStyle>(ACCOUNT_API.profileStyleBuy(id), {})), false);
    if (style) {
      this.styleState.set(style);
      await this.load();
    }
  }

  /** Wears the given item in its slot (or takes it off when it is already worn). */
  async toggleCosmetic(id: string): Promise<void> {
    const items = this.styleState()?.items ?? [];
    const target = items.find((i) => i.id === id);
    if (!target) {
      return;
    }

    const worn = (kind: string) => items.find((i) => i.kind === kind && i.equipped)?.id ?? null;
    const pick = (kind: string) => (target.kind === kind ? (target.equipped ? null : id) : worn(kind));
    const style = await this.act(
      () => firstValueFrom(this.api.put<ProfileStyle>(ACCOUNT_API.profileStyle, { frameId: pick('Frame'), badgeId: pick('Badge'), animationId: pick('ProgressAnimation') })),
      false,
    );
    if (style) {
      this.styleState.set(style);
    }
  }

  async setGoal(item: RewardCatalogItem, saved: boolean): Promise<void> {
    await this.act(() => firstValueFrom(this.api.put<void>(ACCOUNT_API.rewardGoal(item.id), { saved })), false);
    this.catalogState.update((catalog) =>
      catalog
        ? { ...catalog, items: catalog.items.map((i) => (i.id === item.id ? { ...i, isGoal: saved } : i)) }
        : catalog,
    );
  }

  private async loadVault(): Promise<void> {
    try {
      this.vaultState.set(await firstValueFrom(this.api.get<Vault>(ACCOUNT_API.vault)));
    } catch {
      this.vaultState.set(null);
    }
  }

  private async act<T>(action: () => Promise<T>, reload = true): Promise<T | null> {
    this.busyState.set(true);
    this.actionErrorState.set(null);
    try {
      const result = await action();
      if (reload) {
        await this.load();
      }

      return result;
    } catch (error) {
      this.actionErrorState.set(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
      return null;
    } finally {
      this.busyState.set(false);
    }
  }
}
