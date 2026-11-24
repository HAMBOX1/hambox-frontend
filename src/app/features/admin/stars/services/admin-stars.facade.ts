import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ApiClientService } from '../../../../core/api/api-client.service';
import { ADMIN_STARS_API } from '../../../../core/api/api-endpoints';
import { ApiError } from '../../../../core/models/api-error.model';
import { AdminStarsAccount, StarsEarnRule, StarsRuleInput } from '../models/admin-stars.model';

@Injectable()
export class AdminStarsFacade {
  private readonly api = inject(ApiClientService);

  private readonly rulesState = signal<readonly StarsEarnRule[]>([]);
  private readonly loadingState = signal(false);
  private readonly savingState = signal(false);
  private readonly errorState = signal<string | null>(null);
  private readonly accountState = signal<AdminStarsAccount | null>(null);
  private readonly accountLoadingState = signal(false);

  readonly rules = this.rulesState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly saving = this.savingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly account = this.accountState.asReadonly();
  readonly accountLoading = this.accountLoadingState.asReadonly();

  async loadRules(): Promise<void> {
    this.loadingState.set(true);
    this.errorState.set(null);
    try {
      this.rulesState.set(await firstValueFrom(this.api.get<StarsEarnRule[]>(ADMIN_STARS_API.rules)));
    } catch (error) {
      this.errorState.set(this.message(error));
    } finally {
      this.loadingState.set(false);
    }
  }

  saveRule(id: string | null, input: StarsRuleInput): Promise<boolean> {
    return this.run(async () => {
      await firstValueFrom(
        id
          ? this.api.put<StarsEarnRule>(ADMIN_STARS_API.rule(id), input)
          : this.api.post<StarsEarnRule>(ADMIN_STARS_API.rules, input),
      );
      await this.loadRules();
    });
  }

  setActive(id: string, isActive: boolean): Promise<boolean> {
    return this.run(async () => {
      await firstValueFrom(this.api.post<StarsEarnRule>(ADMIN_STARS_API.ruleActive(id), { isActive }));
      await this.loadRules();
    });
  }

  deleteRule(id: string): Promise<boolean> {
    return this.run(async () => {
      await firstValueFrom(this.api.delete<void>(ADMIN_STARS_API.rule(id)));
      await this.loadRules();
    });
  }

  async loadAccount(userId: string): Promise<boolean> {
    this.accountLoadingState.set(true);
    this.errorState.set(null);
    try {
      this.accountState.set(
        await firstValueFrom(
          this.api.get<AdminStarsAccount>(ADMIN_STARS_API.account(userId.trim()), {
            params: { pageNumber: 1, pageSize: 50 },
          }),
        ),
      );
      return true;
    } catch (error) {
      this.accountState.set(null);
      this.errorState.set(this.message(error));
      return false;
    } finally {
      this.accountLoadingState.set(false);
    }
  }

  adjust(userId: string, points: number, reason: string): Promise<boolean> {
    return this.run(async () => {
      this.accountState.set(
        await firstValueFrom(this.api.post<AdminStarsAccount>(ADMIN_STARS_API.adjust(userId), { points, reason })),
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
