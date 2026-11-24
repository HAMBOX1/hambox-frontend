import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ApiClientService } from '../../../../core/api/api-client.service';
import { ADMIN_LOYALTY_API } from '../../../../core/api/api-endpoints';
import { ApiError } from '../../../../core/models/api-error.model';
import { AdminLoyaltyCustomer, LoyaltyRank, LoyaltyRankInput } from '../models/admin-loyalty.model';

@Injectable()
export class AdminLoyaltyFacade {
  private readonly api = inject(ApiClientService);

  private readonly ranksState = signal<readonly LoyaltyRank[]>([]);
  private readonly loadingState = signal(false);
  private readonly savingState = signal(false);
  private readonly errorState = signal<string | null>(null);
  private readonly customerState = signal<AdminLoyaltyCustomer | null>(null);

  readonly ranks = this.ranksState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly saving = this.savingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly customer = this.customerState.asReadonly();

  async loadRanks(): Promise<void> {
    this.loadingState.set(true);
    this.errorState.set(null);
    try {
      this.ranksState.set(await firstValueFrom(this.api.get<LoyaltyRank[]>(ADMIN_LOYALTY_API.ranks)));
    } catch (error) {
      this.errorState.set(this.message(error));
    } finally {
      this.loadingState.set(false);
    }
  }

  saveRank(id: string, input: LoyaltyRankInput): Promise<boolean> {
    return this.run(async () => {
      await firstValueFrom(this.api.put<LoyaltyRank>(ADMIN_LOYALTY_API.rank(id), input));
      await this.loadRanks();
    });
  }

  recalculate(): Promise<boolean> {
    return this.run(async () => {
      await firstValueFrom(this.api.post<number>(ADMIN_LOYALTY_API.recalculate, {}));
    });
  }

  async loadCustomer(userId: string): Promise<boolean> {
    this.errorState.set(null);
    try {
      this.customerState.set(await firstValueFrom(this.api.get<AdminLoyaltyCustomer>(ADMIN_LOYALTY_API.customer(userId.trim()))));
      return true;
    } catch (error) {
      this.customerState.set(null);
      this.errorState.set(this.message(error));
      return false;
    }
  }

  setCustomerRank(userId: string, rankKey: string | null, reason: string): Promise<boolean> {
    return this.run(async () => {
      this.customerState.set(
        await firstValueFrom(this.api.post<AdminLoyaltyCustomer>(ADMIN_LOYALTY_API.setRank(userId), { rankKey, reason })),
      );
    });
  }

  private async run(action: () => Promise<void>): Promise<boolean> {
    this.savingState.set(true);
    this.errorState.set(null);
    try {
      await action();
      return true;
    } catch (error) {
      this.errorState.set(this.message(error));
      return false;
    } finally {
      this.savingState.set(false);
    }
  }

  private message(error: unknown): string {
    return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
  }
}
